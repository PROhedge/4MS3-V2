
const ideaForm = document.getElementById("ideaForm");
const ideaTitle = document.getElementById("ideaTitle");
const ideaDescription = document.getElementById("ideaDescription");
const ideaFormMessage = document.getElementById("ideaFormMessage");
const submitIdeaButton = document.getElementById("submitIdeaButton");

const myIdeasList = document.getElementById("myIdeasList");
const ideasMessage = document.getElementById("ideasMessage");
const refreshIdeasButton = document.getElementById("refreshIdeasButton");


// Load the student's submitted ideas.
async function loadMyIdeas() {
    ideasMessage.textContent = "Loading your ideas...";
    myIdeasList.innerHTML = "";

    try {
        const response = await fetch("/api/website-ideas");

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const ideas = await response.json();

        if (!response.ok) {
            throw new Error(ideas.message || "Could not load ideas.");
        }

        if (!Array.isArray(ideas) || ideas.length === 0) {
            ideasMessage.textContent = "You haven't submitted any ideas yet.";
            return;
        }

        ideasMessage.textContent = "";

        ideas.forEach(idea => {
            const card = document.createElement("div");
            card.className = "my-idea-card";

            const title = document.createElement("h3");
            title.textContent = idea.title;

            const description = document.createElement("p");
            description.textContent = idea.description;

            const status = document.createElement("span");
            status.className = "idea-status";

            const safeStatus = ["pending", "accepted", "rejected"]
                .includes(idea.status)
                ? idea.status
                : "pending";

            status.textContent = safeStatus;
            status.classList.add(safeStatus);

            const date = document.createElement("small");
            date.className = "idea-date";
            date.textContent = idea.created_at
                ? new Date(idea.created_at + " UTC").toLocaleDateString()
                : "";

            card.appendChild(title);
            card.appendChild(description);
            card.appendChild(status);
            card.appendChild(date);

            myIdeasList.appendChild(card);
        });

    } catch (error) {
        console.error("Website ideas loading error:", error);
        ideasMessage.textContent = "Could not load your ideas. Please try again.";
    }
}


// Submit a new idea.
ideaForm.addEventListener("submit", async event => {
    event.preventDefault();

    const title = ideaTitle.value.trim();
    const description = ideaDescription.value.trim();

    if (!title || !description) {
        ideaFormMessage.textContent = "Please complete both fields.";
        return;
    }

    submitIdeaButton.disabled = true;
    submitIdeaButton.textContent = "SUBMITTING...";
    ideaFormMessage.textContent = "";

    try {
        const response = await fetch("/api/website-ideas", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                title,
                description
            })
        });

        const result = await response.json();

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error(result.message || "Could not submit your idea.");
        }

        ideaForm.reset();

        ideaFormMessage.textContent =
            result.message || "Your idea has been submitted!";

        await loadMyIdeas();

    } catch (error) {
        console.error("Website idea submission error:", error);
        ideaFormMessage.textContent = error.message;
    } finally {
        submitIdeaButton.disabled = false;
        submitIdeaButton.textContent = "SUBMIT IDEA →";
    }
});


// Refresh the ideas list.
refreshIdeasButton.addEventListener("click", loadMyIdeas);


// Mobile sidebar.
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

if (menuButton && sidebar) {
    menuButton.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });
}


// Initial load.
loadMyIdeas();
