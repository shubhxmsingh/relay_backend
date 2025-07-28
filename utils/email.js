const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER, // Your Gmail address
    pass: process.env.GMAIL_PASS  // App password (not your Gmail password)
  }
});

async function sendOTPEmail(to, otp) {
  const mailOptions = {
    from: process.env.GMAIL_USER,
    to,
    subject: 'Your OTP for Password Reset',
    text: `Your OTP is: ${otp}. It is valid for 10 minutes.`
  };
  await transporter.sendMail(mailOptions);
}

async function sendTaskAssignmentEmail(to, taskDetails) {
  const { taskName, targetDate, assignedBy, assignedDate } = taskDetails;
  const mailOptions = {
    from: process.env.GMAIL_USER,
    to,
    subject: `New Task Assigned: ${taskName}`,
    html: `
      <div style="font-family: Arial, sans-serif; font-size: 1rem; color: #222;">
        <h2 style="color: #e30613;">You have been assigned a new task!</h2>
        <p><b>Task Name:</b> ${taskName}</p>
        <p><b>Target Date:</b> ${targetDate}</p>
        <p><b>Assigned By:</b> ${assignedBy}</p>
        <p><b>Date of Assignment:</b> ${assignedDate}</p>
        <p style="margin-top: 18px;">Get Further more details from the <b>TaskBoard</b> app.</p>
      </div>
    `
  };
  await transporter.sendMail(mailOptions);
}

module.exports = { sendOTPEmail, sendTaskAssignmentEmail };