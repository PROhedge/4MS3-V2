
const adminContent = document.getElementById("adminContent");

if (adminContent) {
    const adminMessage = document.getElementById("adminMessage");
    const membersTable = document.getElementById("adminMembers");
    const searchInput = document.getElementById("adminSearch");

    let members = [];
    let gallerySubmissions = [];
    let galleryFilter = "pending";
    let tierListMembers = [];

    let websiteIdeas = [];
let websiteIdeasFilter = "pending";

let chatArchives = [];


// ==========================================
// ADMIN: EVENT THEME MANAGER
// ==========================================

const themeMessage = document.getElementById("adminThemeMessage");
const themeButtons = document.querySelectorAll(".theme-select-button");

const themeNames = {
    ramadan: "RAMADAN MUBAREK",
    "eid-fitr": "EID AL-FITR",
    "eid-adha": "EID AL-ADHA",
    exam: "EXAM SEASON",
    default: "NORMAL THEME"
};

async function loadActiveTheme() {
    try {
        const response = await fetch("/api/theme");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not load active theme.");
        }

        updateThemeButtons(data.theme);

    } catch (error) {
        console.error("Theme loading error:", error);
        themeMessage.textContent = error.message;
    }
}

function updateThemeButtons(activeTheme) {
    themeButtons.forEach(button => {
        const isActive = button.dataset.theme === activeTheme;

        button.textContent = isActive
            ? "✓ ACTIVE THEME"
            : button.dataset.theme === "default"
                ? "RESTORE DEFAULT"
                : "ACTIVATE THEME";

        button.disabled = isActive;
        button.classList.toggle("active", isActive);
    });

    themeMessage.textContent =
        `CURRENT THEME: ${themeNames[activeTheme] || activeTheme}`;
}

async function activateTheme(theme) {
    if (!themeNames[theme]) return;

    if (!confirm(`Activate ${themeNames[theme]} for the entire website?`)) {
        return;
    }

    themeMessage.textContent = "Activating theme...";

    themeButtons.forEach(button => {
        button.disabled = true;
    });

    try {
        const response = await fetch("/api/admin/theme", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ theme })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not activate theme.");
        }

        updateThemeButtons(data.theme);

        themeMessage.textContent =
            `SUCCESS! ${themeNames[theme]} is now the active theme.`;

    } catch (error) {
        console.error("Theme activation error:", error);
        themeMessage.textContent = error.message;
        await loadActiveTheme();
    }
}

themeButtons.forEach(button => {
    button.addEventListener("click", () => {
        activateTheme(button.dataset.theme);
    });
});


// ==========================================
// ADMIN: CLASS CHAT ARCHIVES
// ==========================================

async function loadChatArchives() {
    const table = document.getElementById("adminChatArchives");
    const message = document.getElementById("chatArchiveMessage");

    message.textContent = "Loading archived messages...";
    table.replaceChildren();

    try {
        const response = await fetch("/api/admin/chat/archives");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not load chat archives.");
        }

        chatArchives = data.archives || [];
        displayChatArchives();

    } catch (error) {
        console.error("Chat archive error:", error);
        message.textContent = error.message;
    }
}

function displayChatArchives() {
    const table = document.getElementById("adminChatArchives");
    const message = document.getElementById("chatArchiveMessage");
    const search = document
        .getElementById("chatArchiveSearch")
        .value.trim().toLowerCase();

    const filtered = chatArchives.filter(item =>
        String(item.full_name || "").toLowerCase().includes(search) ||
        String(item.message || "").toLowerCase().includes(search)
    );

    table.replaceChildren();

    if (filtered.length === 0) {
        const row = document.createElement("tr");
        const cell = createCell("No archived messages found.");
        cell.colSpan = 4;
        row.appendChild(cell);
        table.appendChild(row);

        message.textContent = "";
        return;
    }

    filtered.forEach(item => {
        const row = document.createElement("tr");

        row.appendChild(createCell(item.full_name || "Unknown student"));
        row.appendChild(createCell(item.message));

        row.appendChild(createCell(
            new Date(item.created_at).toLocaleString()
        ));

        row.appendChild(createCell(
            new Date(item.archived_at).toLocaleString()
        ));

        table.appendChild(row);
    });

    message.textContent =
        `Showing ${filtered.length} of ${chatArchives.length} archived messages.`;
}

    function createCell(text, className = "") {
        const cell = document.createElement("td");
        cell.textContent = text;

        if (className) cell.className = className;

        return cell;
    }

    // STUDENT DIRECTORY
    function displayMembers() {
        const search = searchInput.value.trim().toLowerCase();

        const filtered = members.filter(member =>
            String(member.id).includes(search) ||
            String(member.full_name || "").toLowerCase().includes(search)
        );

        membersTable.replaceChildren();

        if (filtered.length === 0) {
            const row = document.createElement("tr");
            const cell = createCell("No students found.");
            cell.colSpan = 5;
            row.appendChild(cell);
            membersTable.appendChild(row);
            return;
        }

        filtered.forEach(member => {
            const row = document.createElement("tr");

            row.appendChild(createCell(`#${member.id}`));
            row.appendChild(createCell(member.full_name || "Name not set"));

            row.appendChild(createCell(
                member.role || "student",
                `admin-role ${member.role === "admin" ? "admin" : ""}`
            ));

            const statusCell = document.createElement("td");
            const status = document.createElement("span");

            const approved = Number(member.is_approved) === 1;

            status.className = `admin-status ${approved ? "" : "pending"}`;
            status.textContent = approved ? "APPROVED" : "PENDING";

            statusCell.appendChild(status);
            row.appendChild(statusCell);

            const actionCell = document.createElement("td");
            const editButton = document.createElement("button");

            editButton.className = "admin-edit-button";
            editButton.textContent = "EDIT";
            editButton.type = "button";

            editButton.addEventListener("click", () => {
                window.location.href = `admin-member.html?id=${member.id}`;
            });

            actionCell.appendChild(editButton);
            row.appendChild(actionCell);

            membersTable.appendChild(row);
        });

        document.getElementById("memberTableMessage").textContent =
            `Showing ${filtered.length} of ${members.length} students.`;
    }

    // LOAD ADMIN DASHBOARD
    async function loadAdminDashboard() {
        adminMessage.textContent = "Loading administrator dashboard...";
        adminMessage.className = "admin-message";

        try {
            const response = await fetch("/api/admin/members");

            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }

            if (response.status === 403) {
                adminMessage.textContent =
                    "Access denied. Administrator access required.";
                adminMessage.classList.add("error");
                return;
            }

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not load admin dashboard.");
            }

            members = data.members;

            document.getElementById("totalMembers").textContent =
                members.length;

            document.getElementById("totalAdmins").textContent =
                members.filter(member => member.role === "admin").length;

            document.getElementById("approvedMembers").textContent =
                members.filter(member => Number(member.is_approved) === 1).length;

            displayMembers();

            adminMessage.hidden = true;
            adminContent.hidden = false;

        } catch (error) {
            console.error(error);
            adminMessage.textContent = error.message;
            adminMessage.classList.add("error");
        }
    }


    // TIER LIST ADMIN MANAGEMENT

    async function loadAdminTierList() {
        const table = document.getElementById("adminTierList");
        const message = document.getElementById("tierAdminMessage");

        message.textContent = "Loading Tier List...";
        table.innerHTML = "";

        try {
            const response = await fetch("/api/tier-list");
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not load Tier List.");
            }

            tierListMembers = data.leaderboard || [];

            displayAdminTierList();

        } catch (error) {
            console.error(error);
            message.textContent = error.message;
        }
    }

    function displayAdminTierList() {
        const table = document.getElementById("adminTierList");
        const message = document.getElementById("tierAdminMessage");
        const search = document
            .getElementById("tierAdminSearch")
            .value.trim()
            .toLowerCase();

        const filtered = tierListMembers.filter(member =>
            String(member.id).includes(search) ||
            String(member.full_name).toLowerCase().includes(search)
        );

        table.replaceChildren();

        if (filtered.length === 0) {
            const row = document.createElement("tr");
            const cell = createCell("No students found.");
            cell.colSpan = 5;
            row.appendChild(cell);
            table.appendChild(row);

            message.textContent = "";
            return;
        }

        filtered.forEach(member => {
            const row = document.createElement("tr");

            row.appendChild(createCell(`#${member.id}`));
            row.appendChild(createCell(member.full_name));

            const pointsCell = createCell(
                `${Number(member.points) || 0} POINTS`,
                "tier-admin-points"
            );

            row.appendChild(pointsCell);

            const amountCell = document.createElement("td");
            const amountInput = document.createElement("input");

            amountInput.type = "number";
            amountInput.min = "1";
            amountInput.max = "10000";
            amountInput.step = "0.01";
            amountInput.value = "10";
            amountInput.className = "tier-points-input";
            amountInput.setAttribute(
                "aria-label",
                `Points adjustment for ${member.full_name}`
            );

            amountCell.appendChild(amountInput);
            row.appendChild(amountCell);

            const actionsCell = document.createElement("td");
            actionsCell.className = "tier-admin-actions";

            const addButton = document.createElement("button");
            addButton.type = "button";
            addButton.textContent = "+ ADD";
            addButton.className = "tier-add-button";

            addButton.addEventListener("click", () => {
                updateTierPoints(member.id, "add", amountInput.value);
            });

            const removeButton = document.createElement("button");
            removeButton.type = "button";
            removeButton.textContent = "− REMOVE";
            removeButton.className = "tier-remove-button";

            removeButton.addEventListener("click", () => {
                updateTierPoints(member.id, "remove", amountInput.value);
            });

            actionsCell.append(addButton, removeButton);
            row.appendChild(actionsCell);

            table.appendChild(row);
        });

        message.textContent =
            `Showing ${filtered.length} of ${tierListMembers.length} students.`;
    }

    async function updateTierPoints(id, action, amountValue) {
        const amount = Number(amountValue);

        if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 10000 ||
    !/^\d+(\.\d{1,2})?$/.test(String(amountValue))
) {
            alert("Enter a whole number between 1 and 10,000.");
            return;
        }

        const operation = action === "add" ? "add" : "remove";

        const confirmed = confirm(
            `${operation === "add" ? "Add" : "Remove"} ${amount} points ` +
            `${operation === "add" ? "to" : "from"} this student?`
        );

        if (!confirmed) return;

        const message = document.getElementById("tierAdminMessage");
        message.textContent = "Updating points...";

        try {
            const response = await fetch(`/api/admin/tier-list/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    action: operation,
                    amount
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not update points.");
            }

            await loadAdminTierList();

            message.textContent =
                `SUCCESS: ${data.message} New score: ${data.points} points.`;

        } catch (error) {
            console.error(error);
            message.textContent = error.message;
        }
    }


    // GALLERY MODERATION
    async function loadGallerySubmissions() {
        const message = document.getElementById("galleryAdminMessage");
        const grid = document.getElementById("adminGalleryGrid");

        message.textContent = "Loading Gallery submissions...";
        grid.replaceChildren();

        try {
            const response = await fetch("/api/admin/gallery");
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not load Gallery.");
            }

            gallerySubmissions = data.submissions;
            displayGallerySubmissions();

        } catch (error) {
            console.error(error);
            message.textContent = error.message;
        }
    }

    function displayGallerySubmissions() {
        const grid = document.getElementById("adminGalleryGrid");
        const message = document.getElementById("galleryAdminMessage");

        grid.replaceChildren();

        const filtered = galleryFilter === "all"
            ? gallerySubmissions
            : gallerySubmissions.filter(
                item => item.status === galleryFilter
            );

        message.textContent =
            `${filtered.length} submission(s) — ${galleryFilter.toUpperCase()}`;

        if (filtered.length === 0) {
            message.textContent += ". Nothing to display.";
            return;
        }

        filtered.forEach(item => {
            const card = document.createElement("article");
            card.className = "admin-gallery-card";

            const image = document.createElement("img");
            image.src = `/api/gallery/image/${item.id}`;
            image.alt = "Student Gallery submission";
            image.loading = "lazy";

            const info = document.createElement("div");
            info.className = "admin-gallery-info";

            const student = document.createElement("h3");
            student.textContent =
                item.full_name || `Member #${item.member_id}`;

            const date = document.createElement("p");
            date.textContent = new Date(item.created_at).toLocaleString();

            const status = document.createElement("span");
            status.className = `admin-gallery-status ${item.status}`;
            status.textContent = item.status.toUpperCase();

            info.append(student, date, status);

            const actions = document.createElement("div");
            actions.className = "admin-gallery-actions";

            if (item.status !== "approved") {
                const approve = document.createElement("button");
                approve.className = "gallery-approve-button";
                approve.textContent = "APPROVE";

                approve.addEventListener("click", () =>
                    updateGalleryStatus(item.id, "approved")
                );

                actions.appendChild(approve);
            }

            if (item.status !== "rejected") {
                const reject = document.createElement("button");
                reject.className = "gallery-reject-button";
                reject.textContent = "REJECT";

                reject.addEventListener("click", () =>
                    updateGalleryStatus(item.id, "rejected")
                );

                actions.appendChild(reject);
            }

            card.append(image, info, actions);
            grid.appendChild(card);
        });
    }

    async function updateGalleryStatus(id, status) {
        const confirmed = confirm(
            status === "approved"
                ? "Approve this Gallery image?"
                : "Reject this Gallery image?"
        );

        if (!confirmed) return;

        try {
            const response = await fetch(`/api/admin/gallery/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ status })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not update submission.");
            }

            await loadGallerySubmissions();

        } catch (error) {
            alert(error.message);
        }
    }

    // FILTER BUTTONS
    document.querySelectorAll(".gallery-filter").forEach(button => {
        button.addEventListener("click", () => {
            galleryFilter = button.dataset.status;

            document.querySelectorAll(".gallery-filter").forEach(item =>
                item.classList.remove("active")
            );

            button.classList.add("active");
            displayGallerySubmissions();
        });
    });


// ==========================================
// ADMIN ASSETS MANAGEMENT
// ==========================================

async function loadAdminAssets() {
    const table = document.getElementById("adminAssets");
    const message = document.getElementById("adminAssetsMessage");

    message.textContent = "Loading assets...";
    table.replaceChildren();

    try {
        const response = await fetch("/api/assets");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not load assets.");
        }

        const assets = data.assets || [];

        if (assets.length === 0) {
            const row = document.createElement("tr");
            const cell = createCell("No assets uploaded yet.");
            cell.colSpan = 5;
            row.appendChild(cell);
            table.appendChild(row);

            message.textContent = "";
            return;
        }

        assets.forEach(asset => {
            const row = document.createElement("tr");

            row.appendChild(createCell(`#${asset.id}`));
            row.appendChild(createCell(asset.title));
            row.appendChild(createCell(asset.original_name));
            row.appendChild(createCell(asset.created_at));

            const actionCell = document.createElement("td");

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.textContent = "DELETE";
            deleteButton.className = "asset-delete-button";

            deleteButton.addEventListener("click", () => {
                deleteAdminAsset(asset.id, asset.title);
            });

            actionCell.appendChild(deleteButton);
            row.appendChild(actionCell);

            table.appendChild(row);
        });

        message.textContent = `${assets.length} ASSETS AVAILABLE`;

    } catch (error) {
        console.error("Admin Assets error:", error);
        message.textContent = error.message;
    }
}


// UPLOAD ASSET
async function uploadAdminAsset(event) {
    event.preventDefault();

    const titleInput = document.getElementById("assetTitle");
    const fileInput = document.getElementById("assetFile");
    const message = document.getElementById("assetUploadMessage");

    const title = titleInput.value.trim();
    const file = fileInput.files[0];

    if (!title || !file) {
        message.textContent = "Enter a title and select a file.";
        return;
    }

    if (file.size > 20 * 1024 * 1024) {
        message.textContent = "The maximum file size is 20 MB.";
        return;
    }

    const formData = new FormData();
    formData.append("title", title);
    formData.append("file", file);

    message.textContent = "Uploading asset...";

    try {
        const response = await fetch("/api/admin/assets/upload", {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Upload failed.");
        }

        message.textContent = data.message;

        document.getElementById("assetUploadForm").reset();

        await loadAdminAssets();

    } catch (error) {
        console.error("Asset upload error:", error);
        message.textContent = error.message;
    }
}


// DELETE ASSET
async function deleteAdminAsset(id, title) {
    const confirmed = confirm(
        `Are you sure you want to delete "${title}"?`
    );

    if (!confirmed) return;

    const message = document.getElementById("adminAssetsMessage");
    message.textContent = "Deleting asset...";

    try {
        const response = await fetch(`/api/admin/assets/${id}`, {
            method: "DELETE"
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not delete asset.");
        }

        message.textContent = data.message;

        await loadAdminAssets();

    } catch (error) {
        console.error("Asset deletion error:", error);
        message.textContent = error.message;
    }
}


// ==========================================
// ADMIN ACHIEVEMENTS MANAGEMENT
// ==========================================

async function loadAdminAchievements() {
    const table = document.getElementById("adminAchievements");
    const message = document.getElementById("adminAchievementsMessage");

    message.textContent = "Loading achievements...";
    table.replaceChildren();

    try {
        const response = await fetch("/api/achievements");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not load achievements.");
        }

        const achievements = data.achievements || [];

        if (achievements.length === 0) {
            const row = document.createElement("tr");
            const cell = createCell("No achievements created yet.");
            cell.colSpan = 5;
            row.appendChild(cell);
            table.appendChild(row);

            message.textContent = "";
            return;
        }

        achievements.forEach(achievement => {
            const row = document.createElement("tr");

            row.appendChild(createCell(`#${achievement.id}`));
            row.appendChild(createCell(achievement.icon || "🏆"));
            row.appendChild(createCell(achievement.title));
            row.appendChild(createCell(
                achievement.description || "No description"
            ));

            const actionsCell = document.createElement("td");

            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.textContent = "EDIT";
            editButton.className = "admin-edit-button";

            editButton.addEventListener("click", () => {
                document.getElementById("achievementId").value =
                    achievement.id;

                document.getElementById("achievementTitle").value =
                    achievement.title;

                document.getElementById("achievementDescription").value =
                    achievement.description || "";

                document.getElementById("achievementIcon").value =
                    achievement.icon || "";

                document.getElementById("saveAchievementButton").textContent =
                    "SAVE CHANGES";

                document.getElementById("cancelAchievementEdit").hidden =
                    false;

                document.getElementById("achievementAdminMessage").textContent =
                    `Editing achievement #${achievement.id}`;

                document.getElementById("achievementForm").scrollIntoView({
                    behavior: "smooth",
                    block: "center"
                });
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.textContent = "DELETE";
            deleteButton.className = "asset-delete-button";

            deleteButton.addEventListener("click", () => {
                deleteAdminAchievement(
                    achievement.id,
                    achievement.title
                );
            });

            actionsCell.append(editButton, deleteButton);
            row.appendChild(actionsCell);

            table.appendChild(row);
        });

        message.textContent =
            `${achievements.length} ACHIEVEMENT(S) AVAILABLE`;

    } catch (error) {
        console.error("Achievements error:", error);
        message.textContent = error.message;
    }
}


// CREATE OR UPDATE ACHIEVEMENT
async function saveAdminAchievement(event) {
    event.preventDefault();

    const id = document.getElementById("achievementId").value;
    const title = document.getElementById("achievementTitle").value.trim();
    const description =
        document.getElementById("achievementDescription").value.trim();
    const icon = document.getElementById("achievementIcon").value.trim();

    const message = document.getElementById("achievementAdminMessage");

    if (!title) {
        message.textContent = "Please enter an achievement title.";
        return;
    }

    const editing = Boolean(id);

    message.textContent = editing
        ? "Saving changes..."
        : "Creating achievement...";

    try {
        const response = await fetch(
            editing
                ? `/api/admin/achievements/${id}`
                : "/api/admin/achievements",
            {
                method: editing ? "PUT" : "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    title,
                    description,
                    icon
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not save achievement.");
        }

        document.getElementById("achievementForm").reset();
        document.getElementById("achievementId").value = "";

        document.getElementById("saveAchievementButton").textContent =
            "+ CREATE ACHIEVEMENT";

        document.getElementById("cancelAchievementEdit").hidden = true;

        message.textContent = data.message || "Achievement saved successfully.";

        await loadAdminAchievements();

    } catch (error) {
        console.error("Achievement save error:", error);
        message.textContent = error.message;
    }
}


// DELETE ACHIEVEMENT
async function deleteAdminAchievement(id, title) {
    const confirmed = confirm(
        `Are you sure you want to delete "${title}"?`
    );

    if (!confirmed) return;

    const message = document.getElementById("adminAchievementsMessage");
    message.textContent = "Deleting achievement...";

    try {
        const response = await fetch(
            `/api/admin/achievements/${id}`,
            {
                method: "DELETE"
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not delete achievement.");
        }

        await loadAdminAchievements();

        message.textContent =
            data.message || "Achievement deleted successfully.";

    } catch (error) {
        console.error("Achievement deletion error:", error);
        message.textContent = error.message;
    }
}

// ==========================================
// ADMIN WEBSITE IDEAS MANAGEMENT
// ==========================================

async function loadAdminWebsiteIdeas() {
    const table = document.getElementById("adminWebsiteIdeas");
    const message = document.getElementById("adminIdeasMessage");

    message.textContent = "Loading website ideas...";
    table.replaceChildren();

    try {
        const response = await fetch("/api/admin/website-ideas");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || data.message || "Could not load website ideas."
            );
        }

        // Supports either an array or an object containing ideas.
        websiteIdeas = Array.isArray(data)
            ? data
            : (data.ideas || data.submissions || []);

        displayAdminWebsiteIdeas();

    } catch (error) {
        console.error("Admin Website Ideas error:", error);
        message.textContent = error.message;
    }
}


// DISPLAY IDEAS
function displayAdminWebsiteIdeas() {
    const table = document.getElementById("adminWebsiteIdeas");
    const message = document.getElementById("adminIdeasMessage");

    table.replaceChildren();

    const filtered = websiteIdeasFilter === "all"
        ? websiteIdeas
        : websiteIdeas.filter(
            idea => idea.status === websiteIdeasFilter
        );

    if (filtered.length === 0) {
        const row = document.createElement("tr");
        const cell = createCell("No website ideas to display.");
        cell.colSpan = 7;
        row.appendChild(cell);
        table.appendChild(row);

        message.textContent =
            `No ${websiteIdeasFilter} ideas found.`;
        return;
    }

    filtered.forEach(idea => {
        const row = document.createElement("tr");

        row.appendChild(createCell(`#${idea.id}`));
        row.appendChild(createCell(
            idea.full_name || `Member #${idea.member_id}`
        ));
        row.appendChild(createCell(idea.title));
        row.appendChild(createCell(idea.description));

        const date = idea.created_at
            ? new Date(idea.created_at + " UTC").toLocaleDateString()
            : "Unknown";

        row.appendChild(createCell(date));

        const statusCell = document.createElement("td");
        const status = document.createElement("span");

        status.className = `idea-admin-status ${idea.status}`;
        status.textContent = String(idea.status).toUpperCase();

        statusCell.appendChild(status);
        row.appendChild(statusCell);

        const actionsCell = document.createElement("td");
        actionsCell.className = "idea-admin-actions";

        if (idea.status !== "accepted") {
            const acceptButton = document.createElement("button");
            acceptButton.type = "button";
            acceptButton.textContent = "ACCEPT";
            acceptButton.className = "gallery-approve-button";

            acceptButton.addEventListener("click", () => {
                updateWebsiteIdeaStatus(idea.id, "accepted");
            });

            actionsCell.appendChild(acceptButton);
        }

        if (idea.status !== "rejected") {
            const rejectButton = document.createElement("button");
            rejectButton.type = "button";
            rejectButton.textContent = "REJECT";
            rejectButton.className = "gallery-reject-button";

            rejectButton.addEventListener("click", () => {
                updateWebsiteIdeaStatus(idea.id, "rejected");
            });

            actionsCell.appendChild(rejectButton);
        }

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "DELETE";
        deleteButton.className = "asset-delete-button";

        deleteButton.addEventListener("click", () => {
            deleteAdminWebsiteIdea(idea.id, idea.title);
        });

        actionsCell.appendChild(deleteButton);
        row.appendChild(actionsCell);

        table.appendChild(row);
    });

    message.textContent =
        `Showing ${filtered.length} of ${websiteIdeas.length} ideas — ` +
        websiteIdeasFilter.toUpperCase();
}


// ACCEPT OR REJECT AN IDEA
async function updateWebsiteIdeaStatus(id, status) {
    const confirmed = confirm(
        status === "accepted"
            ? "Accept this website idea?"
            : "Reject this website idea?"
    );

    if (!confirmed) return;

    const message = document.getElementById("adminIdeasMessage");
    message.textContent = "Updating idea status...";

    try {
        const response = await fetch(
            `/api/admin/website-ideas/${id}`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ status })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || data.message || "Could not update idea."
            );
        }

        await loadAdminWebsiteIdeas();

    } catch (error) {
        console.error("Website idea update error:", error);
        message.textContent = error.message;
    }
}


// DELETE AN IDEA
async function deleteAdminWebsiteIdea(id, title) {
    const confirmed = confirm(
        `Are you sure you want to delete "${title}"?`
    );

    if (!confirmed) return;

    const message = document.getElementById("adminIdeasMessage");
    message.textContent = "Deleting idea...";

    try {
        const response = await fetch(
            `/api/admin/website-ideas/${id}`,
            { method: "DELETE" }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || data.message || "Could not delete idea."
            );
        }

        await loadAdminWebsiteIdeas();

    } catch (error) {
        console.error("Website idea deletion error:", error);
        message.textContent = error.message;
    }
}

    // EVENT LISTENERS

    // CHAT ARCHIVE EVENT LISTENERS

document.getElementById("refreshChatArchives").addEventListener(
    "click",
    loadChatArchives
);

document.getElementById("chatArchiveSearch").addEventListener(
    "input",
    displayChatArchives
);

// WEBSITE IDEAS EVENT LISTENERS

document.getElementById("refreshAdminIdeas").addEventListener(
    "click",
    loadAdminWebsiteIdeas
);

document.querySelectorAll(".idea-admin-filter").forEach(button => {
    button.addEventListener("click", () => {
        websiteIdeasFilter = button.dataset.status;

        document.querySelectorAll(".idea-admin-filter").forEach(item => {
            item.classList.remove("active");
        });

        button.classList.add("active");

        displayAdminWebsiteIdeas();
    });
});

// ACHIEVEMENTS EVENT LISTENERS
document.getElementById("achievementForm").addEventListener(
    "submit",
    saveAdminAchievement
);

document.getElementById("refreshAdminAchievements").addEventListener(
    "click",
    loadAdminAchievements
);

document.getElementById("cancelAchievementEdit").addEventListener(
    "click",
    () => {
        document.getElementById("achievementForm").reset();

        document.getElementById("achievementId").value = "";

        document.getElementById("saveAchievementButton").textContent =
            "+ CREATE ACHIEVEMENT";

        document.getElementById("cancelAchievementEdit").hidden = true;

        document.getElementById("achievementAdminMessage").textContent =
            "Editing cancelled.";
    }
);


    // ASSETS EVENT LISTENERS
document.getElementById("assetUploadForm").addEventListener(
    "submit",
    uploadAdminAsset
);

document.getElementById("refreshAdminAssets").addEventListener(
    "click",
    loadAdminAssets
);

// TIER LIST EVENT LISTENERS
document.getElementById("tierAdminSearch").addEventListener(
    "input",
    displayAdminTierList
);

document.getElementById("refreshTierListAdmin").addEventListener(
    "click",
    loadAdminTierList
);
    searchInput.addEventListener("input", displayMembers);

    document.getElementById("refreshButton").addEventListener(
        "click",
        loadAdminDashboard
    );

    document.getElementById("refreshGalleryButton").addEventListener(
        "click",
        loadGallerySubmissions
    );

    document.getElementById("logoutButton").addEventListener(
        "click",
        async () => {
            try {
                const response = await fetch("/api/logout", {
                    method: "POST"
                });

                if (!response.ok) throw new Error("Logout failed.");

                window.location.replace("login.html");
            } catch (error) {
                alert(error.message);
            }
        }
    );

    async function initializeAdmin() {
    await loadAdminDashboard();
    await loadActiveTheme();

    if (!adminMessage.hidden) return;

    await loadGallerySubmissions();
    await loadAdminTierList();
    await loadAdminAssets();
    await loadAdminAchievements();
    await loadAdminWebsiteIdeas();
    await loadChatArchives();
}

    initializeAdmin();
}


// =====================================
// ADMIN LEARNING MANAGER
// =====================================

const adminLearningSection = document.getElementById("adminLearningSection");

if (adminLearningSection) {

    const learningForm = document.getElementById("adminLearningForm");
    const learningVideoId = document.getElementById("learningVideoId");
    const learningTitle = document.getElementById("learningTitle");
    const learningSubject = document.getElementById("learningSubject");
    const learningTeacher = document.getElementById("learningTeacher");
    const learningYoutubeUrl = document.getElementById("learningYoutubeUrl");

    const learningFormTitle = document.getElementById("learningFormTitle");
    const learningMessage = document.getElementById("adminLearningMessage");
    const learningList = document.getElementById("adminLearningList");

    const cancelLearningEdit = document.getElementById("cancelLearningEdit");
    const refreshAdminLearning = document.getElementById("refreshAdminLearning");

    // Load all Learning videos
    async function loadAdminLearning() {

        learningList.innerHTML = "<p>Loading videos...</p>";

        try {
            const response = await fetch("/api/learning");

            if (!response.ok) {
                throw new Error("Could not load videos.");
            }

            const videos = await response.json();

            learningList.innerHTML = "";

            if (videos.length === 0) {
                learningList.innerHTML = "<p>No Learning videos added yet.</p>";
                return;
            }

            videos.forEach(video => {

                const card = document.createElement("div");
                card.className = "admin-learning-card";

                const title = document.createElement("h4");
                title.textContent = video.title;

                const subject = document.createElement("p");
                subject.textContent = `Subject: ${video.subject}`;

                const teacher = document.createElement("p");
                teacher.textContent = `Teacher: ${video.teacher}`;

                const actions = document.createElement("div");
                actions.className = "admin-learning-actions";

                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.className = "admin-button secondary";
                editButton.textContent = "EDIT";

                editButton.addEventListener("click", () => {
                    learningVideoId.value = video.id;
                    learningTitle.value = video.title;
                    learningSubject.value = video.subject;
                    learningTeacher.value = video.teacher;
                    learningYoutubeUrl.value = video.youtube_url;

                    learningFormTitle.textContent = "EDIT VIDEO";
                    cancelLearningEdit.hidden = false;

                    learningForm.scrollIntoView({
                        behavior: "smooth",
                        block: "start"
                    });
                });

                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.className = "admin-button";
                deleteButton.textContent = "DELETE";

                deleteButton.addEventListener("click", async () => {

                    if (!confirm(`Delete "${video.title}"?`)) return;

                    try {
                        const response = await fetch(
                            `/api/admin/learning/${video.id}`,
                            { method: "DELETE" }
                        );

                        const result = await response.json();

                        if (!response.ok) {
                            throw new Error(result.message || "Could not delete video.");
                        }

                        learningMessage.textContent = "Video deleted successfully.";
                        loadAdminLearning();

                    } catch (error) {
                        learningMessage.textContent = error.message;
                    }
                });

                actions.append(editButton, deleteButton);
                card.append(title, subject, teacher, actions);
                learningList.appendChild(card);
            });

        } catch (error) {
            console.error("Admin Learning error:", error);
            learningList.textContent = "Could not load Learning videos.";
        }
    }

    // Add or edit a video
    learningForm.addEventListener("submit", async (event) => {

        event.preventDefault();

        const id = learningVideoId.value;

        const videoData = {
            title: learningTitle.value.trim(),
            subject: learningSubject.value.trim(),
            teacher: learningTeacher.value.trim(),
            youtube_url: learningYoutubeUrl.value.trim()
        };

        const url = id
            ? `/api/admin/learning/${id}`
            : "/api/admin/learning";

        const method = id ? "PUT" : "POST";

        try {
            const response = await fetch(url, {
                method,
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(videoData)
            });

            const responseText = await response.text();

let result;

try {
    result = JSON.parse(responseText);
} catch {
    console.error("Server returned HTML instead of JSON:", responseText);

    throw new Error(
        `Server returned an unexpected response (${response.status}). Check the console.`
    );
}

if (!response.ok) {
    throw new Error(result.message || "Could not save video.");
}

            learningMessage.textContent = id
                ? "Video updated successfully."
                : "Video added successfully.";

            resetLearningForm();
            loadAdminLearning();

        } catch (error) {
            learningMessage.textContent = error.message;
        }
    });

    // Reset form
    function resetLearningForm() {
        learningForm.reset();
        learningVideoId.value = "";
        learningFormTitle.textContent = "ADD NEW VIDEO";
        cancelLearningEdit.hidden = true;
    }

    cancelLearningEdit.addEventListener("click", resetLearningForm);

    refreshAdminLearning.addEventListener("click", loadAdminLearning);

    loadAdminLearning();
}