const { google } = require('googleapis');
const { OAuth2Client } = require('google-auth-library');

// Google OAuth 2.0 configuration
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/auth/google/callback';

// Scopes for Google APIs (minimize for least privilege)
const SCOPES = [
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile'
];

// Create OAuth2 client
const oauth2Client = new OAuth2Client(
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI
);

// Generate authorization URL
const getAuthUrl = () => {
    return oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: SCOPES,
        prompt: 'consent' // Force consent screen to get refresh token
    });
};

// Exchange authorization code for tokens
const getTokensFromCode = async (code) => {
    try {
        const { tokens } = await oauth2Client.getToken(code);
        return tokens;
    } catch (error) {
        console.error('Error getting tokens from code:', error);
        throw error;
    }
};

// Refresh access token
const refreshAccessToken = async (refreshToken) => {
    try {
        oauth2Client.setCredentials({
            refresh_token: refreshToken
        });
        const { credentials } = await oauth2Client.refreshAccessToken();
        return credentials;
    } catch (error) {
        // Handle specific OAuth errors
        if (error.response && error.response.data) {
            const errorData = error.response.data;
            if (errorData.error === 'invalid_grant') {
                console.warn('Google refresh token is invalid or expired:', errorData.error_description);
                throw new Error('Google authentication expired. Please reconnect your Google account.');
            }
        }
        console.error('Error refreshing access token:', error.message);
        throw error;
    }
};

// Create Google APIs with OAuth2 client
const createGoogleAPIs = (accessToken) => {
    const auth = new OAuth2Client();
    auth.setCredentials({ access_token: accessToken });

    return {
        tasks: google.tasks({ version: 'v1', auth }),
        calendar: google.calendar({ version: 'v3', auth }),
        gmail: google.gmail({ version: 'v1', auth })
    };
};

module.exports = {
    oauth2Client,
    getAuthUrl,
    getTokensFromCode,
    refreshAccessToken,
    createGoogleAPIs,
    SCOPES
}; 