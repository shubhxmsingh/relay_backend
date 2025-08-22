const Profile = require('../models/profileModel');

const getProfileDetails = async (req, res) => {
    const { EmpCode } = req.params;
    try {
        const profile = await Profile.findByUserId(EmpCode);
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
        const updatedProfile = await Profile.save(EmpCode, fields);
        res.json({ success: true, message: 'Profile details saved.', profile: updatedProfile });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = {
    getProfileDetails,
    saveProfileDetails,
}; 