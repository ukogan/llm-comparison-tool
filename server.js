const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            connectSrc: ["'self'", "https://api.openai.com", "https://api.anthropic.com", "https://generativelanguage.googleapis.com"]
        }
    }
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});
app.use('/api/', limiter);

// Session middleware
app.use(session({
    secret: crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { 
        secure: false, // set to true if using HTTPS
        maxAge: 3600000 // 1 hour
    }
}));

app.use(express.json());
app.use(express.static(__dirname));

const SECRETS_FILE = path.join(__dirname, 'secrets.encrypted');
const ALGORITHM = 'aes-256-cbc';

class SecureSecretsManager {
    constructor() {
        this.cachedSecrets = null;
        this.cacheTimeout = null;
    }

    deriveKey(password, salt) {
        return crypto.pbkdf2Sync(password, salt, 100000, 32, 'sha256');
    }

    encrypt(text, password) {
        const salt = crypto.randomBytes(16);
        const key = this.deriveKey(password, salt);
        const iv = crypto.randomBytes(16);
        
        const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
        
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        
        return {
            salt: salt.toString('hex'),
            iv: iv.toString('hex'),
            encrypted: encrypted
        };
    }

    decrypt(encryptedData, password) {
        try {
            const salt = Buffer.from(encryptedData.salt, 'hex');
            const key = this.deriveKey(password, salt);
            const iv = Buffer.from(encryptedData.iv, 'hex');
            
            const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
            
            let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
            decrypted += decipher.final('utf8');
            
            return decrypted;
        } catch (error) {
            throw new Error('Invalid password or corrupted data');
        }
    }

    saveSecrets(secrets, password) {
        const secretsJson = JSON.stringify(secrets, null, 2);
        const encrypted = this.encrypt(secretsJson, password);
        fs.writeFileSync(SECRETS_FILE, JSON.stringify(encrypted, null, 2));
        this.clearCache();
    }

    loadSecrets(password) {
        if (!fs.existsSync(SECRETS_FILE)) {
            throw new Error('Secrets file not found. Please run setup first.');
        }

        const encryptedData = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'));
        const decryptedJson = this.decrypt(encryptedData, password);
        return JSON.parse(decryptedJson);
    }

    verifyPassword(password) {
        try {
            this.loadSecrets(password);
            return true;
        } catch (error) {
            return false;
        }
    }

    cacheSecrets(secrets) {
        this.cachedSecrets = secrets;
        // Clear cache after 10 minutes for security
        if (this.cacheTimeout) clearTimeout(this.cacheTimeout);
        this.cacheTimeout = setTimeout(() => {
            this.clearCache();
        }, 10 * 60 * 1000);
    }

    clearCache() {
        this.cachedSecrets = null;
        if (this.cacheTimeout) {
            clearTimeout(this.cacheTimeout);
            this.cacheTimeout = null;
        }
    }

    getCachedSecrets() {
        return this.cachedSecrets;
    }
}

const secretsManager = new SecureSecretsManager();

// Middleware to check authentication
function requireAuth(req, res, next) {
    if (!req.session.authenticated) {
        return res.status(401).json({ error: 'Authentication required' });
    }
    next();
}

// Authentication endpoint
app.post('/api/auth', (req, res) => {
    const { password } = req.body;
    
    if (!password) {
        return res.status(400).json({ error: 'Password required' });
    }

    try {
        const secrets = secretsManager.loadSecrets(password);
        req.session.authenticated = true;
        secretsManager.cacheSecrets(secrets);
        res.json({ success: true });
    } catch (error) {
        res.status(401).json({ error: 'Invalid password' });
    }
});

// Get API keys endpoint
app.get('/api/keys', requireAuth, (req, res) => {
    const secrets = secretsManager.getCachedSecrets();
    if (!secrets) {
        return res.status(401).json({ error: 'Session expired. Please re-authenticate.' });
    }
    res.json(secrets);
});

// Logout endpoint
app.post('/api/logout', (req, res) => {
    req.session.destroy();
    secretsManager.clearCache();
    res.json({ success: true });
});

// Proxy endpoints for API calls (to avoid CORS issues)
app.post('/api/openai', requireAuth, async (req, res) => {
    const secrets = secretsManager.getCachedSecrets();
    if (!secrets?.openai_api_key) {
        return res.status(400).json({ error: 'OpenAI API key not configured' });
    }

    try {
        const fetch = (await import('node-fetch')).default;
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${secrets.openai_api_key}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(req.body)
        });

        const data = await response.json();
        if (!response.ok) {
            return res.status(response.status).json(data);
        }
        res.json(data);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/anthropic', requireAuth, async (req, res) => {
    const secrets = secretsManager.getCachedSecrets();
    if (!secrets?.anthropic_api_key) {
        return res.status(400).json({ error: 'Anthropic API key not configured' });
    }

    try {
        const fetch = (await import('node-fetch')).default;
        const response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'x-api-key': secrets.anthropic_api_key,
                'Content-Type': 'application/json',
                'anthropic-version': '2023-06-01'
            },
            body: JSON.stringify(req.body)
        });

        const data = await response.json();
        if (!response.ok) {
            return res.status(response.status).json(data);
        }
        res.json(data);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/google', requireAuth, async (req, res) => {
    const secrets = secretsManager.getCachedSecrets();
    if (!secrets?.google_api_key) {
        return res.status(400).json({ error: 'Google API key not configured' });
    }

    try {
        const fetch = (await import('node-fetch')).default;
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${secrets.google_api_key}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(req.body)
        });

        const data = await response.json();
        if (!response.ok) {
            return res.status(response.status).json(data);
        }
        res.json(data);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'ok', 
        authenticated: !!req.session.authenticated,
        hasSecretsFile: fs.existsSync(SECRETS_FILE)
    });
});

app.listen(PORT, () => {
    console.log(`LLM Comparison Tool server running on http://localhost:${PORT}`);
    console.log(`Secrets file: ${fs.existsSync(SECRETS_FILE) ? 'Found' : 'Not found - run setup first'}`);
    console.log(`To set up API keys, run: npm run setup`);
});