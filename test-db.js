const { getConnection } = require("./db");

async function testDatabase() {
    let connection;

    try {
        connection = await getConnection();

        console.log("Connected to RDS using IAM authentication!");

        const [rows] = await connection.execute(
            "SELECT * FROM user_reports"
        );

        console.log(rows);

    } catch (error) {
        console.error("Database connection failed:");
        console.error(error);

    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

testDatabase();
