const bcrypt = require("bcrypt");

async function main() {
    const users = [
        {
            user_id: 101,
            username: "user101",
            password: "User101@Secure123"
        },
        {
            user_id: 102,
            username: "user102",
            password: "User102@Secure123"
        },
        {
            user_id: 103,
            username: "user103",
            password: "User103@Secure123"
        }
    ];

    for (const user of users) {
        const hash = await bcrypt.hash(user.password, 12);

        console.log(
            `(${user.user_id}, '${user.username}', '${hash}')`
        );
    }
}

main();
