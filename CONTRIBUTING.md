# Contributing to BizScout

Thank you for your interest in contributing to the BizScout! This document provides guidelines and instructions for contributing.

---

## 🤝 How to Contribute

### Reporting Bugs

**Before submitting a bug report:**

1. Check the [existing issues](https://github.com/Tech-Star1/BizScout/issues) to avoid duplicates
2. Review the Troubleshooting section of the [README](README.md)
3. Verify you're using the latest version

**When submitting a bug report, include:**

- Clear, descriptive title
- Steps to reproduce the issue
- Expected vs actual behavior
- Environment details (OS, Node version, AWS region)
- Relevant logs or error messages
- Screenshots if applicable

### Suggesting Features

**Before suggesting a feature:**

1. Check if it's already been suggested
2. Ensure it aligns with project goals
3. Consider if it benefits the core use case (public-source company intelligence)

**When suggesting a feature, include:**

- Clear description of the feature
- Use case and benefits
- Potential implementation approach
- Any relevant examples or mockups

### Pull Requests

**Before submitting a PR:**

1. Fork the repository
2. Create a feature branch from `dev`
3. Follow the development guidelines below
4. Test your changes thoroughly
5. Update documentation as needed

**PR Guidelines:**

- Use clear, descriptive commit messages
- Reference related issues
- Include tests for new features
- Ensure all tests pass
- Update CHANGELOG.md
- Follow existing code style

---

## 🛠️ Development Setup

### Prerequisites

- Node.js 22+
- AWS CLI configured
- Git

### Local Setup

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/BizScout.git
cd BizScout

# Add upstream remote
git remote add upstream https://github.com/Tech-Star1/BizScout.git

# Install dependencies
npm install

# Create .env file
cp .env.example .env
# Edit .env with your credentials

# Run locally
npm run dev
```

---

## 📋 Development Guidelines

### Code Style

**Follow the existing conventions**: match the surrounding code style, keep functions small, and prefer explicit types

**TypeScript/JavaScript:**

- Use TypeScript for all new code
- Follow existing naming conventions
- Add JSDoc comments for functions
- Use meaningful variable names
- Keep functions small and focused

**React Components:**

- Use functional components with hooks
- Follow component structure in existing files
- Use Tailwind CSS for styling
- Ensure accessibility (WCAG 2.1 AA)
- Add proper TypeScript types

**Backend (Lambda):**

- Follow AWS best practices
- Add comprehensive error handling
- Log important events
- Use environment variables for config
- Implement retry strategies

### Testing

**Before submitting:**

```bash
# Run linter
npm run lint

# Run type check
npm run type-check

# Run tests
npm test

# Build to verify
npm run build
```

### Commit Messages

Follow conventional commits format:

```
type(scope): subject

body (optional)

footer (optional)
```

**Types:**

- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

**Examples:**

```
feat(analysis): add support for industry-specific insights

fix(data-collector): handle timeout errors gracefully

docs(readme): update deployment instructions
```

---

## 🔍 Code Review Process

### What We Look For

1. **Functionality**: Does it work as intended?
2. **Code Quality**: Is it clean, readable, maintainable?
3. **Tests**: Are there adequate tests?
4. **Documentation**: Is it properly documented?
5. **Security**: Are there any security concerns?
6. **Performance**: Is it efficient?

### Review Timeline

- Initial review: Within 3-5 business days
- Follow-up reviews: Within 2 business days
- Merge: After approval and passing all checks

---

## 🚫 What Not to Contribute

**Please avoid:**

- Breaking changes without discussion
- Features that don't align with the core use case
- Code that violates security best practices
- Hardcoded credentials or sensitive data
- Large refactors without prior approval
- Changes to core architecture without discussion

---

## 📚 Resources

### Documentation

- [Product Requirements](docs/PRD.md) - What the product does and why
- [Architecture](docs/Backend.md) - System architecture
- [API Documentation](docs/API_Documentation.md) - API reference
- [Deployment Guide](docs/DEPLOYMENT_QUICK_START.md) - Setup and troubleshooting

### AWS Resources

- [Amplify Gen 2 Docs](https://docs.amplify.aws/)
- [Bedrock Documentation](https://docs.aws.amazon.com/bedrock/)
- [Lambda Best Practices](https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html)

---

## 🎯 Priority Areas

We especially welcome contributions in these areas:

### High Priority

- Additional data sources integration
- Enhanced AI prompts for better analysis
- Performance optimizations
- Test coverage improvements
- Documentation improvements

### Medium Priority

- UI/UX enhancements
- Additional analysis types
- Export functionality improvements
- Monitoring and alerting

### Low Priority

- Code refactoring
- Style improvements
- Minor bug fixes

---

## 🔐 Security

**Found a security vulnerability?**

**DO NOT** open a public issue. Instead:

1. Email the maintainers directly
2. Provide detailed description
3. Include steps to reproduce
4. Suggest a fix if possible

We'll respond within 48 hours and work with you to resolve it.

---

## 📝 License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

## 🙏 Recognition

Contributors will be:

- Listed in CONTRIBUTORS.md
- Mentioned in release notes
- Credited in relevant documentation

---

## 💬 Questions?

- **General questions**: Open a GitHub Discussion
- **Bug reports**: Open a GitHub Issue
- **Feature requests**: Open a GitHub Issue with "enhancement" label
- **Security concerns**: Email maintainers directly

---

## 🎉 Thank You!

Your contributions make this project better for everyone. We appreciate your time and effort!

**Happy coding! 🚀**
