require("dotenv").config();
const app = require("./app");
const sequelize = require("./config/sequelize");

const server = app.listen(process.env.PORT, "0.0.0.0", async () => {
  try {
    // sequilize function() sync(), db (create)
    await sequelize.authenticate();
    console.log("DB Conected Sucessfully");

    await sequelize.sync({ force: false, alter: false, logging: false });
    console.log("Your Server is listening on PORT : ", process.env.PORT);
  } catch (err) {
    console.log(err);
    console.log("Error connecting server:::", err.message);

    process.exit(1);
  }
});
