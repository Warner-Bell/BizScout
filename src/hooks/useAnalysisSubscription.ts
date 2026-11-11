import { useState, useEffect, useCallback, useRef } from 'react';
import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../../amplify/data/resource';
import type { Analysis } from '../types/analysis';

/**
 * Custom hook for managing real-time subscriptions to analysis updates.
 *
 * Uses the Amplify Data client's `observeQuery`/`onUpdate` GraphQL
 * subscription so the UI reflects backend status changes (PROCESSING ->
 * COMPLETED/FAILED) as they happen, without polling.
 *
 * NOTE: this replaces a previous mock implementation that used
 * `setInterval` + `Math.random()` to fake "live" updates. This version
 * subscribes to real AppSync events for the specific analysis id.
 */

const client = generateClient<Schema>();

interface SubscriptionState {
  isConnected: boolean;
  error: string | null;
  lastUpdate: Date | null;
  retryCount: number;
}

interface AnalysisSubscriptionHook {
  subscriptionState: SubscriptionState;
  subscribe: (analysisId: string) => void;
  unsubscribe: () => void;
  reconnect: () => void;
}

// Minimal shape of the subscription handle we retain, to avoid depending on
// Amplify's internal Subscription type across versions.
interface SubscriptionHandle {
  unsubscribe: () => void;
}

export const useAnalysisSubscription = (
  onAnalysisUpdate: (analysis: Analysis) => void
): AnalysisSubscriptionHook => {
  const [subscriptionState, setSubscriptionState] = useState<SubscriptionState>(
    {
      isConnected: false,
      error: null,
      lastUpdate: null,
      retryCount: 0,
    }
  );

  // Hold the live subscription and the id/callback in refs so the subscribe/
  // unsubscribe callbacks stay stable and don't churn the effect in the
  // consuming component.
  const subscriptionRef = useRef<SubscriptionHandle | null>(null);
  const analysisIdRef = useRef<string | null>(null);
  const onUpdateRef = useRef(onAnalysisUpdate);
  onUpdateRef.current = onAnalysisUpdate;

  const teardown = useCallback(() => {
    if (subscriptionRef.current) {
      subscriptionRef.current.unsubscribe();
      subscriptionRef.current = null;
    }
  }, []);

  const subscribe = useCallback(
    (id: string) => {
      // Replace any existing subscription first.
      teardown();
      analysisIdRef.current = id;

      setSubscriptionState((prev) => ({
        ...prev,
        isConnected: false,
        error: null,
      }));

      try {
        // Subscribe to updates for this specific analysis. We use
        // observeQuery with a filter on the id and react to snapshots; the
        // Amplify Data client pushes a new snapshot whenever the underlying
        // record changes (status, results, etc.).
        const sub = client.models.Analysis.observeQuery({
          filter: { id: { eq: id } },
        }).subscribe({
          next: ({ items }) => {
            const updated = items.find((item) => item.id === id);
            setSubscriptionState((prev) => ({
              ...prev,
              isConnected: true,
              error: null,
              lastUpdate: new Date(),
              retryCount: 0,
            }));
            if (updated) {
              onUpdateRef.current(updated as unknown as Analysis);
            }
          },
          error: (err: unknown) => {
            console.error('[useAnalysisSubscription] subscription error:', err);
            setSubscriptionState((prev) => ({
              ...prev,
              isConnected: false,
              error: err instanceof Error ? err.message : 'Subscription error',
            }));
          },
        });

        subscriptionRef.current = sub as unknown as SubscriptionHandle;
      } catch (error) {
        setSubscriptionState((prev) => ({
          ...prev,
          error: error instanceof Error ? error.message : 'Subscription failed',
          isConnected: false,
        }));
      }
    },
    [teardown]
  );

  const unsubscribe = useCallback(() => {
    teardown();
    analysisIdRef.current = null;
    setSubscriptionState((prev) => ({
      ...prev,
      isConnected: false,
      error: null,
    }));
  }, [teardown]);

  const reconnect = useCallback(() => {
    const id = analysisIdRef.current;
    if (!id) return;
    setSubscriptionState((prev) => ({
      ...prev,
      retryCount: prev.retryCount + 1,
    }));
    subscribe(id);
  }, [subscribe]);

  // Auto-reconnect with capped backoff if the connection errors out.
  useEffect(() => {
    if (
      subscriptionState.error &&
      analysisIdRef.current &&
      subscriptionState.retryCount < 5
    ) {
      const retryDelay = Math.min(
        1000 * Math.pow(2, subscriptionState.retryCount),
        30000
      );
      const timer = setTimeout(reconnect, retryDelay);
      return () => clearTimeout(timer);
    }
  }, [subscriptionState.error, subscriptionState.retryCount, reconnect]);

  // Clean up on unmount.
  useEffect(() => {
    return () => {
      teardown();
    };
  }, [teardown]);

  return {
    subscriptionState,
    subscribe,
    unsubscribe,
    reconnect,
  };
};
