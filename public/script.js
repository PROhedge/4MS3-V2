
// MOBILE MENU
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

if (menuButton && sidebar) {
    menuButton.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });

    document.addEventListener("click", (event) => {
        if (
            window.innerWidth <= 750 &&
            !sidebar.contains(event.target) &&
            !menuButton.contains(event.target)
        ) {
            sidebar.classList.remove("open");
        }
    });
}

// CREW PAGE
const crewGrid = document.getElementById("crewGrid");

if (crewGrid) {
    const searchInput = document.getElementById("crewSearch");
    const genderFilter = document.getElementById("genderFilter");
    const crewCount = document.getElementById("crewCount");
    const crewMessage = document.getElementById("crewMessage");

    let allMembers = [];

    function displayCrew() {
        const search = searchInput.value.trim().toLowerCase();
        const gender = genderFilter.value;

        const filtered = allMembers.filter(member => {
            const matchesSearch =
                member.full_name.toLowerCase().includes(search) ||
                String(member.id).includes(search);

            const matchesGender =
                gender === "all" || member.gender === gender;

            return matchesSearch && matchesGender;
        });

        crewGrid.replaceChildren();
        crewCount.textContent = filtered.length;

        if (filtered.length === 0) {
            crewMessage.textContent = "No members found.";
            return;
        }

        crewMessage.textContent =
            `Showing ${filtered.length} of ${allMembers.length} members.`;

        filtered.forEach(member => {
            const card = document.createElement("article");
            card.className =
                `member-card ${member.gender === "girl" ? "girl" : "boy"}`;

            card.tabIndex = 0;
card.setAttribute("role", "link");
card.setAttribute(
    "aria-label",
    `Open profile for ${member.full_name || "member " + member.id}`
);

card.addEventListener("click", () => {
    window.location.href = `profile.html?id=${member.id}`;
});

card.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        window.location.href = `profile.html?id=${member.id}`;
    }
});

            const number = document.createElement("span");
            number.className = "member-number";
            number.textContent = `MEMBER #${member.id}`;

            const avatar = document.createElement("div");
            avatar.className = "member-avatar";

            const name = member.full_name.trim();
            avatar.textContent = name
                ? name.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase()
                : "?";

            const memberName = document.createElement("h3");
            memberName.className = "member-name";
            memberName.textContent = name || "Name to be added";

            const role = document.createElement("p");
            role.className = "member-role";
            role.textContent = member.gender === "girl" ? "Crew member" : "Crew member";

            card.append(number, avatar, memberName, role);
            crewGrid.appendChild(card);
        });
    }

    async function loadCrew() {
        try {
            const response = await fetch("/api/crew");

            if (!response.ok) {
                throw new Error("Could not load crew.");
            }

            const data = await response.json();
            allMembers = data.members;

            displayCrew();
        } catch (error) {
            console.error(error);
            crewMessage.textContent =
                "Unable to load the crew. Please refresh the page.";
        }
    }

    searchInput.addEventListener("input", displayCrew);
    genderFilter.addEventListener("change", displayCrew);

    loadCrew();
}


// INDIVIDUAL MEMBER PROFILE
const profileContent = document.getElementById("profileContent");

if (profileContent) {
    const profileMessage = document.getElementById("profileMessage");
    const params = new URLSearchParams(window.location.search);
    const memberId = params.get("id");

    async function loadProfile() {
        if (!memberId || !/^\d+$/.test(memberId)) {
            profileMessage.textContent = "Invalid member number.";
            return;
        }

        try {
            const response = await fetch(`/api/crew/${memberId}`);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not load profile.");
            }

            const member = data.member;
            const fullName = member.full_name.trim();

            document.title = `4MS3 V2 | ${fullName || "Member Profile"}`;

            document.getElementById("profileName").textContent =
                fullName || "Name to be added";

            document.getElementById("profileNumber").textContent =
                `MEMBER #${member.id}`;

            document.getElementById("infoNumber").textContent =
                member.id;

            document.getElementById("profileAvatar").textContent =
                fullName
                    ? fullName.split(/\s+/).map(part => part[0]).join("").slice(0, 2).toUpperCase()
                    : "?";

            const achievementList =
                document.getElementById("achievementList");

            achievementList.replaceChildren();

            if (
                Array.isArray(member.achievements) &&
                member.achievements.length > 0
            ) {
                member.achievements.forEach(item => {
                    const element = document.createElement("div");
                    element.className = "profile-data-item";
                    element.textContent =
                        typeof item === "string"
                            ? item
                            : item.title || "Achievement";

                    achievementList.appendChild(element);
                });
            } else {
                achievementList.textContent =
                    "No achievements have been added yet.";
                achievementList.className = "profile-empty";
            }

            const statsList = document.getElementById("statsList");
            statsList.replaceChildren();

            const stats = member.stats || {};
            const statEntries = Object.entries(stats);

            if (statEntries.length > 0) {
                statEntries.forEach(([key, value]) => {
                    const element = document.createElement("div");
                    element.className = "profile-data-item";
                    element.textContent =
                        `${key.replace(/_/g, " ")}: ${String(value)}`;

                    statsList.appendChild(element);
                });
            } else {
                statsList.textContent =
                    "No statistics have been added yet.";
                statsList.className = "profile-empty";
            }

            profileMessage.hidden = true;
            profileContent.hidden = false;

        } catch (error) {
            console.error(error);
            profileMessage.textContent = error.message;
        }
    }

    loadProfile();
}


// AUTHENTICATION PAGES
const currentPage = window.location.pathname.split("/").pop();

const isAuthPage = ["login.html", "activate.html"].includes(currentPage);

// Check whether the visitor already has an account session.
async function checkExistingSession() {
    if (isAuthPage) {
        try {
            const response = await fetch("/api/me");

            if (response.ok) {
                window.location.replace("index.html");
            }
        } catch (error) {
            console.error("Session check failed:", error);
        }

        return;
    }

    try {
        const response = await fetch("/api/me");

        if (!response.ok) {
            window.location.replace("login.html");
        }
    } catch (error) {
        console.error("Session check failed:", error);
        window.location.replace("login.html");
    }
}

checkExistingSession();
// ==========================================
// CLASS CHAT UNREAD MESSAGE BADGES
// ==========================================

if (
    document.getElementById("chatQuickBadge") ||
    document.getElementById("chatNavBadge")
) {
    const quickBadge = document.getElementById("chatQuickBadge");
    const navBadge = document.getElementById("chatNavBadge");

    let unreadCheckRunning = false;

    async function updateChatUnreadBadges() {
        if (unreadCheckRunning) return;
        unreadCheckRunning = true;

        try {
            const meResponse = await fetch("/api/me");
            if (!meResponse.ok) return;

            const meData = await meResponse.json();

            if (!meData.member || meData.guest) return;

            const memberId = meData.member.id;
            const storageKey = `chatLastRead_${memberId}`;

            let lastRead = localStorage.getItem(storageKey);

            if (!lastRead) {
                lastRead = new Date().toISOString();
                localStorage.setItem(storageKey, lastRead);
            }

            const messagesResponse = await fetch("/api/chat/messages");
            if (!messagesResponse.ok) return;

            const messagesData = await messagesResponse.json();

            const unread = (messagesData.messages || []).filter(message =>
                Number(message.member_id) !== Number(memberId) &&
                new Date(message.created_at).getTime() >
                new Date(lastRead).getTime()
            ).length;

            [quickBadge, navBadge].filter(Boolean).forEach(badge => {
                badge.textContent = unread > 99 ? "99+" : String(unread);
                badge.hidden = unread === 0;
            });

        } catch (error) {
            console.error("Chat unread count error:", error);
        } finally {
            unreadCheckRunning = false;
        }
    }

    updateChatUnreadBadges();
    setInterval(updateChatUnreadBadges, 10000);
}

// LOGIN FORM
const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async event => {
        event.preventDefault();

        const message = document.getElementById("loginMessage");
        const button = loginForm.querySelector("button");

        message.textContent = "";
        message.className = "auth-message";
        button.disabled = true;

        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    memberNumber: document.getElementById("memberNumber").value,
                    password: document.getElementById("password").value
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Login failed.");
            }

            message.textContent = "Login successful! Redirecting...";
            message.classList.add("success");

            window.location.replace("index.html");

        } catch (error) {
            message.textContent = error.message;
            button.disabled = false;
        }
    });
}

// GUEST LOGIN
const guestLoginButton = document.getElementById("guestLoginButton");

if (guestLoginButton) {
    guestLoginButton.addEventListener("click", async () => {
        const message = document.getElementById("loginMessage");

        guestLoginButton.disabled = true;
        message.textContent = "Entering as guest...";
        message.className = "auth-message";

        try {
            const response = await fetch("/api/auth/guest", {
                method: "POST"
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Guest login failed.");
            }

            message.textContent = "Welcome, Guest! Redirecting...";
            message.classList.add("success");

            window.location.replace("index.html");

        } catch (error) {
            message.textContent = error.message;
            guestLoginButton.disabled = false;
        }
    });
}

// LOGOUT
const logoutButton = document.getElementById("logoutButton");

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;
        logoutButton.textContent = "LOGGING OUT...";

        try {
            const response = await fetch("/api/logout", {
                method: "POST"
            });

            if (!response.ok) {
                throw new Error("Logout failed.");
            }

            window.location.replace("login.html");

        } catch (error) {
            alert(error.message);
            logoutButton.disabled = false;
            logoutButton.textContent = "LOG OUT";
        }
    });
}

// FIRST-TIME ACCOUNT ACTIVATION
const activateForm = document.getElementById("activateForm");

if (activateForm) {
    activateForm.addEventListener("submit", async event => {
        event.preventDefault();

        const message = document.getElementById("activateMessage");
        const button = activateForm.querySelector("button");

        const password = document.getElementById("newPassword").value;
        const confirmation = document.getElementById("confirmPassword").value;

        message.textContent = "";
        message.className = "auth-message";

        if (password !== confirmation) {
            message.textContent = "Your passwords do not match.";
            return;
        }

        button.disabled = true;

        try {
            const response = await fetch("/api/auth/activate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    fullName: document.getElementById("activateName").value.trim(),
                    memberNumber: document.getElementById("activateNumber").value,
                    activationCode: document.getElementById("activationCode").value.trim(),
                    password
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Account activation failed.");
            }

            message.textContent = "Account activated! Opening your dashboard...";
            message.classList.add("success");

            window.location.replace("index.html");

        } catch (error) {
            message.textContent = error.message;
            button.disabled = false;
        }
    });
}

// ==========================================
// GLOBAL EVENT THEME
// ==========================================

function updateWelcomeTheme(theme) {
    const title = document.getElementById("welcomeTitle");
    const description = document.getElementById("welcomeDescription");

    if (!title || !description) return;

    const messages = {
        default: {
            title: 'WELCOME TO<br><span>4MS3 V2</span>',
            description: "One class. One community. A whole new experience. Your class network starts here."
        },
        ramadan: {
            title: 'RAMADAN<br><span>MOUBAREK</span>',
            description: "Wishing the entire 4MS3 community a blessed and peaceful Ramadan."
        },
        "eid-fitr": {
            title: '<span>SAHA EIDAK!</span>',
            description: "Wishing everyone in 4MS3 a wonderful and joyful Eid al-Fitr!"
        },
        "eid-adha": {
            title: '<span>SAHA EIDAK!</span>',
            description: "Wishing everyone in 4MS3 a wonderful and joyful Eid al-Adha!"
        },
        exam: {
            title: 'TIME TO<br><span>STUDY!</span>',
            description: "Stay focused, prepare well, and give your best. Good luck to everyone!"
        }
    };

    const message = messages[theme] || messages.default;

    title.innerHTML = message.title;
    description.textContent = message.description;
}

async function loadWebsiteTheme() {
    try {
        const response = await fetch("/api/theme");

        if (!response.ok) {
            throw new Error("Could not load website theme.");
        }

        const data = await response.json();

        const allowedThemes = [
            "default",
            "ramadan",
            "eid-fitr",
            "eid-adha",
            "exam"
        ];

        const theme = allowedThemes.includes(data.theme)
            ? data.theme
            : "default";

        document.documentElement.dataset.theme = theme;
updateWelcomeTheme(theme);
updateBrandLogo(theme);

    } catch (error) {
        console.error("Website theme loading error:", error);
        document.documentElement.dataset.theme = "default";
updateWelcomeTheme("default");
updateBrandLogo("default");
    }
}

function updateBrandLogo(theme) {
    const logo = document.getElementById("eventBrandLogo");

    if (!logo) return;

    const logos = {
    default: "/assets/themes/default/logo.png",
    ramadan: "/assets/themes/ramadan/logo.png",
    "eid-fitr": "/assets/themes/eid-fitr/logo.png",
    "eid-adha": "/assets/themes/eid-adha/logo.png",
    exam: "/assets/themes/exam/logo.png"
};

    if (logos[theme]) {
        logo.src = logos[theme];
    } else {
        logo.removeAttribute("src");
    }
}

loadWebsiteTheme();