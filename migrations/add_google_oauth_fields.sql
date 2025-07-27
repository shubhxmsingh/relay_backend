-- Add missing Google OAuth fields to Users table (assuming google_access_token already exists)
ALTER TABLE Users 
ADD google_refresh_token NVARCHAR(MAX) NULL,
    google_token_expires_at DATETIME NULL;

-- Add missing Google sync fields to tasks table (assuming google_task_id already exists)
ALTER TABLE tasks 
ADD synced_to_google BIT DEFAULT 0,
    google_event_id NVARCHAR(255) NULL;

-- Create index for better performance
CREATE INDEX IX_Users_GoogleTokens ON Users(google_access_token, google_token_expires_at);
CREATE INDEX IX_tasks_GoogleSync ON tasks(synced_to_google, google_task_id, google_event_id); 