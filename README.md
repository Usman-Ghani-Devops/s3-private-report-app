# Secure User Report App

A secure Node.js/Express application that allows authenticated users to access **only their own reports** stored in a **private Amazon S3 bucket**.

The application runs on a **public Amazon EC2 instance** so users can access the web application, while the reports remain private in S3 and the database remains private in Amazon RDS.

---

# Project Overview

The main purpose of this project is to build a secure report-access system where multiple users can log in and access **only their own report**.

Each user report stored in a private Amazon S3 bucket.

The user does not receive direct access to the S3 bucket. Instead, the Node.js application retrieves the report from S3 using the IAM Role attached to the EC2 instance.

The application implements the following flow:

1. The user opens the web application.
2. The user logs in using a username and password.
3. Node.js retrieves the user's record from Amazon RDS.
4. The password is verified using bcrypt.
5. Express creates a session for the authenticated user.
6. The application gets the authenticated user's `user_id` from the session.
7. The application queries the `user_reports` table.
8. RDS returns the S3 object key associated with that user.
9. Node.js uses the EC2 IAM Role to access the private S3 bucket.
10. The application retrieves the report using S3 `GetObject`.
11. Node.js returns the report to the authenticated user.

---

# Architecture

```text
                              INTERNET
                                  |
                                  v
                         +----------------+
                         |      USER      |
                         +-------+--------+
                                 |
                                 | Login / Request Report
                                 v
                    +---------------------------+
                    |       PUBLIC EC2          |
                    |                           |
                    |   Node.js + Express       |
                    |   Authentication          |
                    |   Session Management      |
                    |   AWS SDK                 |
                    +------------+--------------+
                                 |
                    +------------+-------------+
                    |                          |
                    v                          v
             +-------------+          +------------------+
             |  RDS MySQL  |          |    PRIVATE S3    |
             |             |          |                  |
             | users       |          | Reports          |
             | user_reports|          | user-101/...     |
             |             |          | user-102/...     |
             +-------------+          | user-103/...     |
                                      +------------------+
                                             ^
                                             |
                                      EC2 IAM Role
```

---

# AWS Services Used

## Amazon EC2

The Node.js application runs on a **public Amazon EC2 instance**.

The EC2 instance is publicly accessible so users can access the application.

The application runs on port `3000`.

Example:

```text
http://EC2_PUBLIC_IP:3000
```

The EC2 instance also has an IAM Role attached to it.

The IAM Role allows the Node.js application to access the private S3 bucket without storing AWS access keys in the application.

---

## Amazon RDS MySQL

A **new Amazon RDS MySQL instance** was created manually using the AWS Management Console.

### Configuration

| Setting | Value |
|---|---|
| Engine | MySQL |
| Public Access | No |
| Database | `report_database` |
| Database User | `report_user` |
| IAM Database Authentication | Enabled |

The RDS instance is not publicly accessible.

The database, tables, users, and initial data were created manually using MySQL.

The database stores:

- User IDs
- Usernames
- Bcrypt password hashes
- S3 object keys

---

## Amazon S3

Amazon S3 is used to store the actual reports.

The S3 bucket is private.

### Bucket Name

```text
company-reports-123
```

### Example Report Objects

```text
reports/user-101/report-101.txt
reports/user-102/report-102.txt
reports/user-103/report-103.txt
```

Users do not directly access these S3 objects.

---

## IAM Role

An IAM Role is attached to the EC2 instance.

The role provides the permissions required by the Node.js application to access the private S3 bucket.

The application does not store long-term AWS access keys.

The access flow is:

```text
Node.js Application
        |
        v
     AWS SDK
        |
        v
    EC2 IAM Role
        |
        v
Temporary AWS Credentials
        |
        v
   Private S3 Bucket
```

---

# S3 Structure

The S3 bucket contains one report for each user.

```text
company-reports-123/
└── reports/
    ├── user-101/
    │   └── report-101.txt
    │
    ├── user-102/
    │   └── report-102.txt
    │
    └── user-103/
        └── report-103.txt
```

For example:

```text
reports/user-101/report-101.txt
```

is an **S3 Object Key**.

The application needs both the bucket name and object key to retrieve the report.

```text
Bucket Name:
company-reports-123

Object Key:
reports/user-101/report-101.txt
```

The bucket name is configured in the Node.js application.

The object key is stored in RDS because it is different for each user.

---

# Database Design

The RDS MySQL database is:

```text
report_database
```

The MySQL application user is:

```text
report_user
```

The database contains two main tables:

```text
users
user_reports
```

The database, tables, users, and initial data were created manually.

---

## Users Table

The `users` table stores authentication information.

| Column | Description |
|---|---|
| `user_id` | Unique ID of the user |
| `username` | Username used for login |
| `password_hash` | Bcrypt hash of the user's password |

Example:

| user_id | username | password_hash |
|---:|---|---|
| 101 | `user101` | Bcrypt hash |
| 102 | `user102` | Bcrypt hash |
| 103 | `user103` | Bcrypt hash |

Passwords are **not stored as plaintext**.

---

## User Reports Table

The `user_reports` table maps each user to their report stored in S3.

| user_id | s3_key |
|---:|---|
| 101 | `reports/user-101/report-101.txt` |
| 102 | `reports/user-102/report-102.txt` |
| 103 | `reports/user-103/report-103.txt` |

The `s3_key` column stores the S3 Object Key.

---

# Authentication

The application uses username and password authentication.

The login process is:

```text
User
 |
 | Username + Password
 v
Node.js / Express
 |
 v
RDS MySQL
 |
 | Retrieve password_hash
 v
bcrypt.compare()
 |
 +---- Match ----> Login Successful
 |
 +---- No Match -> Login Failed
```

---

# Password Hashing

The application uses **bcrypt** to protect user passwords.

For example, the user enters:

```text
User101@Secure123
```

The database does not store the plaintext password.

Instead, it stores a bcrypt hash similar to:

```text
$2b$12$...
```

The application verifies the password using:

```javascript
bcrypt.compare(password, user.password_hash)
```

Bcrypt does not decrypt the stored password hash.

Instead, it verifies whether the entered password matches the stored bcrypt hash.

### Password Verification

```text
User enters password
        |
        v
bcrypt.compare()
        |
        v
Stored bcrypt hash
        |
        v
Password matches?
      /       \
    YES        NO
     |          |
     v          v
   Login      Reject
```

---

# Session Authentication

After a successful login, Express creates a session for the authenticated user.

For example:

```text
userId = 101
```

The browser receives a session cookie.

On subsequent requests, the browser sends the session cookie back to the application.

The application uses:

```javascript
req.session.userId
```

to identify the authenticated user.

The application does not rely on a user ID directly supplied by the browser to determine the authenticated user's identity.

### Session Flow

```text
Login
  |
  v
Password Verified
  |
  v
Session Created
  |
  v
userId = 101
  |
  v
Authenticated User
```

---

# Session Secret

Express Session uses a secret to sign the session cookie.

Example:

```javascript
secret: "YOUR_SESSION_SECRET"
```

The session secret helps protect the integrity of the session information.

If an attacker modifies signed session information, the signature will no longer be valid.

The session secret is configured directly in the application for this project.

---

# User-to-Report Mapping

Each user has one report.

```text
User 101
   |
   +---- reports/user-101/report-101.txt

User 102
   |
   +---- reports/user-102/report-102.txt

User 103
   |
   +---- reports/user-103/report-103.txt
```

The authenticated user's ID is used to find the corresponding report.

For example:

```text
Session:
userId = 101

        |
        v

RDS MySQL

        |
        v

reports/user-101/report-101.txt
```

---

# Report Access Flow

When User 101 logs in and requests the report:

```text
User 101
   |
   | Login
   v
Node.js / Express
   |
   | Verify password
   v
bcrypt.compare()
   |
   | Password valid
   v
Express Session
   |
   | userId = 101
   v
RDS MySQL
   |
   | Find report for user_id = 101
   v
reports/user-101/report-101.txt
   |
   v
AWS SDK
   |
   v
EC2 IAM Role
   |
   v
Private S3
   |
   | GetObject
   v
report-101.txt
   |
   v
Node.js
   |
   v
User 101
```

---

# RDS Report Lookup

The application uses the authenticated user's ID to find the S3 Object Key.

Example:

```sql
SELECT s3_key
FROM user_reports
WHERE user_id = 101;
```

The database returns:

```text
reports/user-101/report-101.txt
```

The application then uses this value as the S3 Object Key.

---

# S3 GetObject

The AWS SDK for JavaScript is used to retrieve the report from S3.

The application creates a `GetObjectCommand`:

```javascript
const command = new GetObjectCommand({
    Bucket: S3_BUCKET,
    Key: s3Key
});
```

This prepares the S3 request.

The actual request is sent to AWS when:

```javascript
const result = await s3Client.send(command);
```

is executed.

### Request Flow

```text
GetObjectCommand()
        |
        v
Prepare S3 Request
        |
        v
s3Client.send(command)
        |
        v
Amazon S3 GetObject API
        |
        v
Requested Report
        |
        v
Node.js
```

---

# Private S3 Access

The S3 bucket remains private.

The user does not directly access S3.

Instead:

```text
User
 |
 v
Node.js Application
 |
 v
EC2 IAM Role
 |
 v
Private S3
 |
 v
Report
 |
 v
Node.js
 |
 v
User
```

The browser does not need:

- AWS credentials
- S3 credentials
- Direct S3 permissions
- A public S3 report URL

---

# User Isolation

The application ensures that each authenticated user accesses their own report.

For User 101:

```text
Session
   |
   +-- userId = 101
            |
            v
         RDS MySQL
            |
            v
reports/user-101/report-101.txt
```

For User 102:

```text
Session
   |
   +-- userId = 102
            |
            v
         RDS MySQL
            |
            v
reports/user-102/report-102.txt
```

Therefore:

```text
User 101 → Report 101
User 102 → Report 102
User 103 → Report 103
```

The application uses the authenticated session to determine the user instead of trusting an arbitrary user ID supplied by the client.

---

# Downloading Reports

The application can return the report as a download.

For example:

```http
Content-Disposition: attachment
```

The report is still retrieved from the private S3 bucket through Node.js.

The user does not receive direct public access to the S3 object.

---

# Security

The project implements the following security mechanisms:

- Private S3 bucket
- EC2 IAM Role for S3 access
- No long-term AWS access keys stored in the application
- Bcrypt password hashing
- Express session authentication
- Private RDS instance
- User-to-report mapping
- User-specific report authorization
- Application-controlled S3 access

### Security Model

```text
Authenticated User
        |
        v
Node.js / Express
        |
        v
Express Session
        |
        v
Authenticated User ID
        |
        v
RDS MySQL
        |
        v
User → S3 Object Mapping
        |
        v
EC2 IAM Role
        |
        v
Private S3
        |
        v
User's Report
```

---

# Technologies Used

| Category | Technology |
|---|---|
| Programming Language | Node.js |
| Web Framework | Express.js |
| Password Hashing | bcrypt |
| Session Management | express-session |
| Database | MySQL |
| Database Hosting | Amazon RDS |
| Object Storage | Amazon S3 |
| Compute | Amazon EC2 |
| AWS Access | IAM Role |
| AWS SDK | AWS SDK for JavaScript |

---

# Project Structure

```text
secure-user-report-app/
│
├── server.js
├── create-users.js
├── package.json
├── db.js
├── test-db.js
├── package-lock.json
├── .gitignore
└── README.md
```

### `server.js`

The main Node.js and Express application.

It handles:

- User login
- Password verification
- Session management
- RDS communication
- S3 communication
- Report retrieval

# Installation

Clone the repository:

```bash
git clone https://github.com/YOUR_USERNAME/secure-user-report-app.git
```

Move into the project directory:

```bash
cd secure-user-report-app
```

Install the dependencies:

```bash
npm install
```

---

# Running the Application

Start the Node.js application:

```bash
node server.js
```

The application runs on:

```text
Port: 3000
```

Access the application through the EC2 public IP:

```text
http://EC2_PUBLIC_IP:3000
```

---

# Test Users

The following users were created for testing:

| User | User ID | Username | Password |
|---|---:|---|---|
| User 101 | 101 | `user101` | `User101@Secure123` |
| User 102 | 102 | `user102` | `User102@Secure123` |
| User 103 | 103 | `user103` | `User103@Secure123` |

> These are test credentials used during development.

---

# Example S3 Mapping

## User 101

```text
User ID: 101
Username: user101

Bucket:
company-reports-123

Object Key:
reports/user-101/report-101.txt
```

## User 102

```text
User ID: 102
Username: user102

Bucket:
company-reports-123

Object Key:
reports/user-102/report-102.txt
```

## User 103

```text
User ID: 103
Username: user103

Bucket:
company-reports-123

Object Key:
reports/user-103/report-103.txt
```

---

# Manual AWS Configuration

The following resources were created manually during this project.

## EC2

- Public EC2 instance
- Node.js installed
- Application running on port `3000`
- IAM Role attached to EC2
- Security Group configured for application access

## RDS

- New Amazon RDS MySQL instance
- Public Access disabled
- IAM Database Authentication enabled
- `report_database` created
- `report_user` created
- `users` table created
- `user_reports` table created
- Test users entered manually
- User-to-report mappings entered manually
- RDS Security Group configured to allow EC2 access

## S3

- `company-reports-123` bucket created
- Reports uploaded manually
- S3 bucket kept private
- Report Object Keys created using the `reports/user-XXX/` structure

## IAM

- IAM Role created for EC2
- S3 permissions attached to the EC2 Role
- RDS IAM authentication permission configured for the application database user

---

# Project Scope

This project demonstrates:

- Node.js backend development
- Express.js
- User authentication
- Bcrypt password hashing
- Session-based authentication
- MySQL
- Amazon RDS
- Amazon S3
- S3 Object Keys
- AWS SDK
- EC2 IAM Roles
- IAM Database Authentication
- Private S3 access
- Private RDS
- User-to-report mapping
- User-specific authorization
- Secure report retrieval
- AWS security concepts

The RDS instance, database, users, tables, and initial data were created manually.

The S3 bucket and report objects were also created manually.

---

# Final Architecture

```text
                         INTERNET
                             |
                             v
                       +-----------+
                       |   USER    |
                       +-----+-----+
                             |
                             | Login
                             v
                  +----------------------+
                  |      PUBLIC EC2      |
                  |                      |
                  | Node.js + Express    |
                  | Authentication       |
                  | Sessions             |
                  | AWS SDK              |
                  +-----+----------+-----+
                        |          |
                        |          |
                        v          v
                  +---------+  +----------------+
                  |   RDS   |  |  PRIVATE S3    |
                  |  MySQL  |  |                |
                  |         |  | Reports        |
                  | users   |  | user-101/...   |
                  | reports |  | user-102/...   |
                  +---------+  | user-103/...   |
                               +----------------+
                                      ^
                                      |
                                EC2 IAM Role
```

---

# Conclusion

This project demonstrates a secure approach to serving user-specific reports from a private Amazon S3 bucket.

The user interacts with the Node.js application, while the application controls access to the private reports.

The main security flow is:

```text
User
 |
 v
Authentication
 |
 v
Express Session
 |
 v
Authenticated User ID
 |
 v
RDS MySQL
 |
 v
User's S3 Object Key
 |
 v
EC2 IAM Role
 |
 v
Private S3
 |
 v
User's Report
```

Each authenticated user can access their own report without receiving direct access to the private S3 bucket or AWS credentials.
