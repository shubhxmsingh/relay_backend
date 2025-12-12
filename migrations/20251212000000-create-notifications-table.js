'use strict';

module.exports = {
    async up(queryInterface, Sequelize) {
        await queryInterface.createTable('notifications', {
            id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.literal('NEWID()'),
            },
            user_id: {
                type: Sequelize.UUID,
                allowNull: false,
                references: {
                    model: 'users',
                    key: 'id',
                },
                onUpdate: 'CASCADE',
                onDelete: 'CASCADE',
            },
            type: {
                type: Sequelize.STRING(50),
                allowNull: false,
            },
            title: {
                type: Sequelize.STRING(255),
                allowNull: false,
            },
            message: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            priority: {
                type: Sequelize.STRING(20),
                allowNull: true,
                defaultValue: 'normal',
            },
            task_id: {
                type: Sequelize.UUID,
                allowNull: true,
                references: {
                    model: 'tasks',
                    key: 'id',
                },
                onUpdate: 'CASCADE',
                onDelete: 'SET NULL',
            },
            task_title: {
                type: Sequelize.STRING(255),
                allowNull: true,
            },
            metadata: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            is_read: {
                type: Sequelize.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('GETUTCDATE()'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('GETUTCDATE()'),
            },
        });

        // Add indexes
        await queryInterface.addIndex('notifications', ['user_id', 'created_at'], {
            name: 'IX_notifications_user_id_created_at'
        });

        // Filtered index for unread notifications
        // Note: Sequelize addIndex doesn't fully support 'where' clause for all dialects in a standard way in older versions,
        // but we can try passing it or use raw query if needed. 
        // For MSSQL, we can use a raw query for the filtered index to be safe, or try the standard way.
        // Let's try the standard way first, but if it's complex, a raw query is safer.
        // The model has: { where: { is_read: false }, fields: ['user_id', 'is_read'] }

        try {
            await queryInterface.addIndex('notifications', ['user_id', 'is_read'], {
                name: 'IX_notifications_user_id_is_read_unread',
                where: { is_read: false }
            });
        } catch (err) {
            console.warn('Could not create filtered index via standard API, trying raw SQL...', err.message);
            await queryInterface.sequelize.query(`
            CREATE INDEX IX_notifications_user_id_is_read_unread 
            ON notifications (user_id, is_read) 
            WHERE is_read = 0
        `);
        }
    },

    async down(queryInterface, Sequelize) {
        await queryInterface.dropTable('notifications');
    }
};
