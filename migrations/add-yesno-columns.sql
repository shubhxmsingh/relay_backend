-- Add missing columns to YesNo table if they don't exist

-- Planning Stage Columns
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'plannedFromTime')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [plannedFromTime] NVARCHAR(255) NULL;
    PRINT 'Added column: plannedFromTime';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'plannedToTime')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [plannedToTime] NVARCHAR(255) NULL;
    PRINT 'Added column: plannedToTime';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'planningStatus')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [planningStatus] NVARCHAR(50) DEFAULT 'pending' NOT NULL;
    PRINT 'Added column: planningStatus';
END;

-- Execution Stage Columns
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'actualSubject')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [actualSubject] NVARCHAR(255) NULL;
    PRINT 'Added column: actualSubject';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'actualFromTime')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [actualFromTime] NVARCHAR(255) NULL;
    PRINT 'Added column: actualFromTime';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'actualToTime')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [actualToTime] NVARCHAR(255) NULL;
    PRINT 'Added column: actualToTime';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'plannedQty')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [plannedQty] DECIMAL(10, 2) NULL;
    PRINT 'Added column: plannedQty';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'actualQty')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [actualQty] DECIMAL(10, 2) NULL;
    PRINT 'Added column: actualQty';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'qtyDifference')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [qtyDifference] DECIMAL(10, 2) NULL;
    PRINT 'Added column: qtyDifference';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'marks')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [marks] NVARCHAR(255) NULL;
    PRINT 'Added column: marks';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'yesStatus')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [yesStatus] BIT NULL;
    PRINT 'Added column: yesStatus';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'noStatus')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [noStatus] BIT NULL;
    PRINT 'Added column: noStatus';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'executionStatus')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [executionStatus] NVARCHAR(50) DEFAULT 'pending' NOT NULL;
    PRINT 'Added column: executionStatus';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'executionDate')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [executionDate] DATETIMEOFFSET NULL;
    PRINT 'Added column: executionDate';
END;

-- Recurrence Columns
IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'recurrenceGroupId')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [recurrenceGroupId] UNIQUEIDENTIFIER NULL;
    PRINT 'Added column: recurrenceGroupId';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'occurrenceDate')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [occurrenceDate] DATETIMEOFFSET NULL;
    PRINT 'Added column: occurrenceDate';
END;

IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'YesNo' AND COLUMN_NAME = 'isRecurring')
BEGIN
    ALTER TABLE [dbo].[YesNo] ADD [isRecurring] BIT DEFAULT 0 NOT NULL;
    PRINT 'Added column: isRecurring';
END;

PRINT 'Schema migration completed successfully!';
