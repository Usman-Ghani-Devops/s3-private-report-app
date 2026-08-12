const mysql = require("mysql2/promise");
const { Signer } = require("@aws-sdk/rds-signer");

const config = {
    region: "eu-north-1",
    hostname: "database-1.c34y688ki6kq.eu-north-1.rds.amazonaws.com",
    port: 3306,
    username: "report_user",
    database: "report_database"
};

async function getConnection() {
    const signer = new Signer({
        region: config.region,
        hostname: config.hostname,
        port: config.port,
        username: config.username
    });

    const token = await signer.getAuthToken();

    return mysql.createConnection({
        host: config.hostname,
        port: config.port,
        user: config.username,
        password: token,
        database: config.database,

        ssl: {
            rejectUnauthorized: false
        },

        authPlugins: {
            mysql_clear_password: () => () => token
        }
    });
}

module.exports = { getConnection };
