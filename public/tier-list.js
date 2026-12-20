
const tierListContainer = document.getElementById("tierListContainer");
const tierListMessage = document.getElementById("tierListMessage");
const refreshTierListButton = document.getElementById("refreshTierListButton");

function getRankClass(position) {
    if (position === 1) return "rank-first";
    if (position === 2) return "rank-second";
    if (position === 3) return "rank-third";
    return "";
}

async function loadTierList() {
    tierListMessage.textContent = "Loading rankings...";
    tierListContainer.innerHTML = "";

    try {
        const response = await fetch("/api/tier-list");

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error("Could not load the Tier List.");
        }

        const data = await response.json();
        const members = data.leaderboard || [];

        if (members.length === 0) {
            tierListMessage.textContent = "No rankings available yet.";
            return;
        }

        tierListMessage.textContent =
            `${members.length} CLASS MEMBERS RANKED`;

        members.forEach((member, index) => {
            const position = member.position || index + 1;
            const card = document.createElement("article");

            card.className =
                `tier-member-card ${getRankClass(position)}`;

            const rank = document.createElement("div");
            rank.className = "tier-rank";
            rank.textContent = `#${position}`;

            const details = document.createElement("div");
            details.className = "tier-member-details";

            const name = document.createElement("h3");
            name.textContent = member.full_name;

            const subtitle = document.createElement("p");
            subtitle.textContent = position === 1
                ? "TOP RANKED MEMBER"
                : "4MS3 CREW MEMBER";

            details.append(name, subtitle);

            const points = document.createElement("div");
            points.className = "tier-points";

            const score = document.createElement("strong");
            score.textContent = Number(member.points) || 0;

            const label = document.createElement("span");
            label.textContent = "POINTS";

            points.append(score, label);

            card.append(rank, details, points);
            tierListContainer.appendChild(card);
        });

    } catch (error) {
        console.error(error);
        tierListMessage.textContent =
            "Unable to load the rankings. Please refresh.";
    }
}

refreshTierListButton.addEventListener("click", loadTierList);

loadTierList();
