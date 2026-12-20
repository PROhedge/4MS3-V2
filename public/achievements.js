
const achievementsGrid = document.getElementById("achievementsGrid");
const achievementsMessage = document.getElementById("achievementsMessage");
const refreshAchievementsButton = document.getElementById("refreshAchievementsButton");

// Format achievement date.
function formatAchievementDate(date) {
    if (!date) return "DATE UNAVAILABLE";

    const parsedDate = new Date(date.replace(" ", "T") + "Z");

    if (Number.isNaN(parsedDate.getTime())) {
        return "DATE UNAVAILABLE";
    }

    return parsedDate.toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric"
    });
}


// Load achievements from the server.
async function loadAchievements() {
    achievementsMessage.textContent = "Loading achievements...";
    achievementsMessage.className = "achievements-message";
    achievementsGrid.innerHTML = "";

    try {
        const response = await fetch("/api/achievements");

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not load achievements.");
        }

        const achievements = data.achievements || [];

        if (achievements.length === 0) {
            achievementsMessage.style.display = "none";

            achievementsGrid.innerHTML = `
                <div class="achievements-empty">
                    <h3>NO ACHIEVEMENTS YET</h3>
                    <p>Class achievements will appear here once the admin adds them.</p>
                </div>
            `;

            return;
        }

        achievementsMessage.style.display = "none";

        achievements.forEach(achievement => {
            const card = document.createElement("article");
            card.className = "achievement-card";

            const icon = document.createElement("div");
            icon.className = "achievement-icon";
            icon.textContent = achievement.icon || "🏆";

            const title = document.createElement("h3");
            title.textContent = achievement.title;

            const description = document.createElement("p");
            description.textContent = achievement.description || "No description provided.";

            const date = document.createElement("span");
            date.className = "achievement-date";
            date.textContent = formatAchievementDate(achievement.created_at);

            card.append(icon, title, description, date);
            achievementsGrid.appendChild(card);
        });

    } catch (error) {
        console.error("Achievements error:", error);

        achievementsMessage.style.display = "block";
        achievementsMessage.className = "achievements-message error";
        achievementsMessage.textContent = error.message;
    }
}


// Refresh button.
refreshAchievementsButton.addEventListener("click", loadAchievements);


// Initial loading.
loadAchievements();
