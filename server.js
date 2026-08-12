const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");

const { getConnection } = require("./db");

const {
    S3Client,
    GetObjectCommand
} = require("@aws-sdk/client-s3");

const app = express();

const PORT = 3000;
const AWS_REGION = "eu-north-1";
const S3_BUCKET = "company-reports-123";

const s3 = new S3Client({
    region: AWS_REGION
});

app.use(express.urlencoded({ extended: true }));

app.use(
    session({
        secret: "b04f3cea0f8df4af5d6ada0167953dbb0d311f59f12baa026e945e7469684d2d",
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            secure: false,
            sameSite: "lax"
        }
    })
);


/*
--------------------------------------------------
LOGIN PAGE
--------------------------------------------------
*/

app.get("/", (req, res) => {

    if (req.session.userId) {
        return res.send(`
            <h1>Secure Report System</h1>

            <p>Logged in as User ${req.session.userId}</p>

            <a href="/download">Download My Report</a>

            <br><br>

            <a href="/logout">Logout</a>
        `);
    }

    res.send(`
        <h1>Secure Report System</h1>

        <form method="POST" action="/login">

            <label>Username:</label>
            <input
                type="text"
                name="username"
                required
            >

            <br><br>

            <label>Password:</label>
            <input
                type="password"
                name="password"
                required
            >

            <br><br>

            <button type="submit">
                Login
            </button>

        </form>
    `);
});


/*
--------------------------------------------------
LOGIN
--------------------------------------------------
*/

app.post("/login", async (req, res) => {

    const { username, password } = req.body;

    let connection;

    try {

        connection = await getConnection();

        const [rows] = await connection.execute(
            `
            SELECT user_id, username, password_hash
            FROM users
            WHERE username = ?
            `,
            [username]
        );

        if (rows.length === 0) {
            return res.status(401).send("Invalid username or password");
        }

        const user = rows[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).send("Invalid username or password");
        }

        /*
        Store authenticated user ID
        in the server-side session.
        */

        req.session.userId = user.user_id;

        res.redirect("/");

    } catch (error) {

        console.error(error);

        res.status(500).send(
            "Login failed"
        );

    } finally {

        if (connection) {
            await connection.end();
        }

    }
});


/*
--------------------------------------------------
DOWNLOAD MY REPORT
--------------------------------------------------
*/

app.get("/download", async (req, res) => {

    /*
    IMPORTANT:

    We DO NOT accept userId from the browser.

    The user ID comes from the authenticated session.
    */

    if (!req.session.userId) {
        return res.redirect("/");
    }

    const userId = req.session.userId;

    let connection;

    try {

        connection = await getConnection();

        const [rows] = await connection.execute(
            `
            SELECT s3_key
            FROM user_reports
            WHERE user_id = ?
            `,
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).send(
                "Your report was not found."
            );
        }

        const s3Key = rows[0].s3_key;

        console.log(
            `User ${userId} downloading ${s3Key}`
        );

        const command = new GetObjectCommand({
            Bucket: S3_BUCKET,
            Key: s3Key
        });

        const result = await s3.send(command);

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="report-${userId}.txt"`
        );

        res.setHeader(
            "Content-Type",
            result.ContentType ||
            "application/octet-stream"
        );

        result.Body.pipe(res);

    } catch (error) {

        console.error(
            "Download error:",
            error
        );

        if (!res.headersSent) {
            res.status(500).send(
                "Unable to download report"
            );
        }

    } finally {

        if (connection) {
            await connection.end();
        }

    }
});


/*
--------------------------------------------------
LOGOUT
--------------------------------------------------
*/

app.get("/logout", (req, res) => {

    req.session.destroy(() => {
        res.redirect("/");
    });

});


/*
--------------------------------------------------
START SERVER
--------------------------------------------------
*/

app.listen(PORT, "0.0.0.0", () => {

    console.log(
        `Server running on port ${PORT}`
    );

});
