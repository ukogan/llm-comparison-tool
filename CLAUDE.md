# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a secure LLM comparison tool that allows users to send prompts to multiple language models (OpenAI GPT-4, Anthropic Claude, Google Gemini) simultaneously and compare their responses side-by-side. The application features password-protected API key storage using AES encryption.

## Architecture

**Frontend-Backend Split:**
- `llm-comparison.html` - Self-contained frontend with embedded CSS/JS
- `server.js` - Express.js backend with security middleware and API proxying
- `setup-secrets.js` - Interactive CLI tool for encrypted API key configuration

**Security Layer:**
- API keys are encrypted using AES-256-GCM with PBKDF2 key derivation (100,000 iterations)
- Session-based authentication with 1-hour expiration
- Rate limiting (100 requests/15 minutes per IP)
- API calls are proxied through backend to avoid exposing keys to browser
- CSP headers and Helmet.js security middleware

**Key Classes:**
- `SecureSecretsManager` (server.js) - Handles encryption/decryption and caching of API keys
- `LLMComparison` (frontend) - Manages authentication flow and parallel API calls

## Development Commands

**Setup and Run:**
```bash
npm install                 # Install dependencies
npm run setup              # Interactive API key configuration (creates secrets.encrypted)
npm start                  # Start server on port 3001 (or PORT env var)
```

**Server runs on port 3001** (changed from 3000 to avoid conflicts)

## API Architecture

**Authentication Flow:**
1. Frontend sends master password to `/api/auth`
2. Server decrypts secrets.encrypted file and caches keys (10-min timeout)
3. Session-based auth for subsequent requests

**LLM API Proxying:**
- `/api/openai` - Proxies to OpenAI chat completions
- `/api/anthropic` - Proxies to Anthropic messages API  
- `/api/google` - Proxies to Google Generative AI API

All LLM calls go through backend to keep API keys secure and handle CORS.

## Security Considerations

- The `secrets.encrypted` file contains encrypted API keys and requires master password
- Master password cannot be recovered if lost - requires re-running setup
- Server uses session-based auth with automatic cache expiration for security
- Frontend disables prompt input until authenticated
- All API keys are proxied through backend, never exposed to browser

## File Structure

- `secrets.encrypted` - Encrypted API keys (created by setup script)
- `secrets.example.json` - Example format for API keys
- `create-demo-secrets.js` - Helper script for creating demo/test secrets

## Claude Code Git Workflow (Branch Protection Alternative)

Since this is a private repo on GitHub free plan, use these workflow rules to achieve similar safety as branch protection:

**Required Workflow:**
1. **NEVER push directly to main** - Always work on feature branches
2. **Always create PRs** - Use `gh pr create` even for solo work to document changes
3. **Required checks before merge** - Run these commands and fix any failures:
   ```bash
   npm run lint           # Code style and quality
   npm run typecheck      # TypeScript validation (if applicable)
   npm test              # All tests must pass
   npm run build         # Ensure build succeeds
   ```

**Branch Naming Convention:**
- Use descriptive branch names: `feature/add-rate-limiting`, `fix/auth-session-timeout`, `refactor/secrets-manager`
- Prefix with type: `feature/`, `fix/`, `hotfix/`, `refactor/`, `docs/`

**Commit Message Format:**
- Use conventional commits: `feat(auth): add session timeout`, `fix(api): handle rate limit errors`
- Be specific and descriptive in commit messages

**PR Requirements:**
- **Title**: Clear, specific description of the change
- **Body**: Must include Summary section and Test plan
- **Link issues**: Reference any related issues or tasks
- **Small PRs**: Keep changes focused (< 400 lines when possible)

**Security Checks:**
- **NEVER commit secrets** - Double-check diffs before committing
- **Review dependencies** - Be cautious with new package additions
- **Validate inputs** - Ensure any new endpoints handle malicious input

**Pre-merge Checklist:**
- [ ] All tests pass
- [ ] Linting passes
- [ ] Build succeeds
- [ ] No secrets in diff
- [ ] PR has clear description
- [ ] Changes are backwards compatible

## Known Issues

- Setup script's hidden password input has compatibility issues with some environments
- Encryption currently has some compatibility issues with newer Node.js crypto API
- Server defaults to port 3001 due to common port 3000 conflicts
- these files should be loaded every time you start work on this repository: General directions are provided in 
  '/Users/urikogan/code/ODCV-pilots/general approach to ODCV.md' controls monitoring approach is here '/Users/urikogan/code/ODCV-pilots/Controls adoption monitoring - PRD.pdf' and how we will monitor progress steps is here '/Users/urikogan/code/ODCV-pilots/pilot measurement KPIs for each step.pdf'.