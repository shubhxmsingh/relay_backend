const { User: SUser } = require('../sequelize-models');

const getProfileDetails = async (req, res) => {
    const { EmpCode } = req.params;
    try {
        const profile = await SUser.findOne({ 
            where: { employee_code: EmpCode },
            attributes: { exclude: ['password_hash'] }
        });
        if (!profile) {
            return res.status(404).json({ message: 'Profile not found' });
        }
        res.json(profile);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

const saveProfileDetails = async (req, res) => {
    try {
        const { EmpCode, ...fields } = req.body;
        const updatedProfile = await SUser.update(fields, {
            where: { employee_code: EmpCode },
            returning: true
        });
        res.json({ success: true, message: 'Profile details saved.', profile: updatedProfile });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = {
    getProfileDetails,
    saveProfileDetails,
}; 