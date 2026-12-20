
const editForm = document.getElementById("studentEditForm");

if (editForm) {
    const message = document.getElementById("editMessage");
    const params = new URLSearchParams(window.location.search);
    const memberId = params.get("id");

    function showMessage(text, error = false) {
        message.hidden = false;
        message.textContent = text;
        message.className = error
            ? "admin-message error"
            : "admin-message";
    }

    async function loadStudent() {
        if (!memberId || !/^\d+$/.test(memberId)) {
            showMessage("Invalid student number.", true);
            return;
        }

        try {
            const response = await fetch(`/api/admin/members/${memberId}`);
            const data = await response.json();

            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }

            if (response.status === 403) {
                showMessage("Administrator access required.", true);
                return;
            }

            if (!response.ok) {
                throw new Error(data.error || "Could not load student.");
            }

            const member = data.member;

            document.title = `4MS3 V2 | Edit ${member.full_name}`;

            document.getElementById("editMemberNumber").value = member.id;
            document.getElementById("editFullName").value =
                member.full_name || "";

            document.getElementById("editAchievements").value =
                Array.isArray(member.achievements)
                    ? member.achievements.join("\n")
                    : "";

            const statsText = Object.entries(member.stats || {})
                .map(([key, value]) => `${key}: ${value}`)
                .join("\n");

            document.getElementById("editStats").value = statsText;

            message.hidden = true;
            editForm.hidden = false;

        } catch (error) {
            showMessage(error.message, true);
        }
    }

    editForm.addEventListener("submit", async event => {
        event.preventDefault();

        const saveButton = editForm.querySelector("button[type='submit']");
        saveButton.disabled = true;

        const achievements = document.getElementById("editAchievements")
            .value.split("\n")
            .map(item => item.trim())
            .filter(Boolean);

        const stats = {};

        const statsLines = document.getElementById("editStats")
            .value.split("\n")
            .filter(line => line.trim());

        for (const line of statsLines) {
            const separator = line.indexOf(":");

            if (separator < 1) {
                showMessage(
                    `Invalid statistic: "${line}". Use Name: Value.`,
                    true
                );
                saveButton.disabled = false;
                return;
            }

            const key = line.slice(0, separator).trim();
            const value = line.slice(separator + 1).trim();

            if (!key || !value || Object.hasOwn(stats, key)) {
                showMessage(
                    "Check your statistics. Names must be unique and values cannot be empty.",
                    true
                );
                saveButton.disabled = false;
                return;
            }

            stats[key] = value;
        }

        try {
            const response = await fetch(`/api/admin/members/${memberId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    fullName: document.getElementById("editFullName").value,
                    achievements,
                    stats
                })
            });

            const data = await response.json();

            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }

            if (!response.ok) {
                throw new Error(data.error || "Could not save changes.");
            }

            showMessage("Student profile saved successfully!");
        } catch (error) {
            showMessage(error.message, true);
        } finally {
            saveButton.disabled = false;
        }
    });

    loadStudent();
}
