const { User: SUser } = require("../models");

const getProfileDetails = async (req, res) => {
  const { EmpCode } = req.params;
  try {
    const profile = await SUser.findOne({
      where: { employee_code: EmpCode },
      attributes: { exclude: ["password_hash"] },
    });

    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const plainProfile = profile.toJSON();

    const normalized = {
      id: plainProfile.id,
      employee_code: plainProfile.employee_code,
      email: plainProfile.email,
      first_name: plainProfile.first_name,
      last_name: plainProfile.last_name,
      department_id: plainProfile.department_id,
      designation_id: plainProfile.designation_id,
      contact_no: plainProfile.contact_no,
      location: plainProfile.location,
      dob: plainProfile.dob,
      gender: plainProfile.gender,
      joining_date: plainProfile.joining_date,
      skills: plainProfile.skills,
      l1_manager_id: plainProfile.l1_manager_id,
      l2_manager_id: plainProfile.l2_manager_id,
      created_at: plainProfile.created_at,
      updated_at: plainProfile.updated_at,
    };

    res.json({ success: true, profile: normalized });
  } catch (err) {
    console.error("getProfileDetails error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const saveProfileDetails = async (req, res) => {
  try {
    const { EmpCode, ...fields } = req.body;
    if (!EmpCode) {
      return res
        .status(400)
        .json({ success: false, message: "EmpCode is required" });
    }

    const [affectedRows] = await SUser.update(fields, {
      where: { employee_code: EmpCode },
    });

    if (!affectedRows) {
      return res
        .status(404)
        .json({ success: false, message: "Profile not found" });
    }

    const updatedProfile = await SUser.findOne({
      where: { employee_code: EmpCode },
      attributes: { exclude: ["password_hash"] },
    });

    res.json({
      success: true,
      message: "Profile details saved.",
      profile: updatedProfile,
    });
  } catch (err) {
    console.error("saveProfileDetails error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = {
  getProfileDetails,
  saveProfileDetails,
};
