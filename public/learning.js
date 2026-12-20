
const learningGrid = document.getElementById("learningGrid");
const learningMessage = document.getElementById("learningMessage");
const refreshLearningButton = document.getElementById("refreshLearningButton");

async function loadLearningVideos() {
    learningGrid.innerHTML = "";
    learningMessage.textContent = "Loading videos...";

    try {
        const response = await fetch("/api/learning");

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error("Could not load videos.");
        }

        const videos = await response.json();

        learningMessage.textContent = "";

        if (!videos.length) {
            learningGrid.innerHTML = `
                <div class="learning-empty">
                    <h3>NO VIDEOS AVAILABLE</h3>
                    <p>Our teachers haven't shared any videos yet.</p>
                </div>
            `;
            return;
        }

        videos.forEach(video => {
            if (!video.video_id) return;

            const card = document.createElement("div");
            card.className = "learning-card";

            const link = document.createElement("a");
            link.href = video.youtube_url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";

            const thumbnail = document.createElement("div");
            thumbnail.className = "learning-thumbnail";

            const image = document.createElement("img");
            image.src = `https://img.youtube.com/vi/${encodeURIComponent(video.video_id)}/hqdefault.jpg`;
            image.alt = `Thumbnail for ${video.title}`;
            image.loading = "lazy";

            const play = document.createElement("div");
            play.className = "learning-play";
            play.textContent = "▶";

            thumbnail.append(image, play);

            const content = document.createElement("div");
            content.className = "learning-card-content";

            const subject = document.createElement("span");
            subject.className = "learning-subject";
            subject.textContent = video.subject;

            const title = document.createElement("h3");
            title.textContent = video.title;

            const teacher = document.createElement("p");
            teacher.className = "learning-teacher";
            teacher.textContent = `Teacher: ${video.teacher}`;

            content.append(subject, title, teacher);
            link.append(thumbnail, content);
            card.appendChild(link);
            learningGrid.appendChild(card);
        });

    } catch (error) {
        console.error("Learning error:", error);
        learningMessage.textContent = "Could not load Learning videos. Please try again.";
    }
}

refreshLearningButton.addEventListener("click", loadLearningVideos);

loadLearningVideos();


// Mobile sidebar
const menuButton = document.getElementById("menuButton");
const sidebar = document.getElementById("sidebar");

if (menuButton && sidebar) {
    menuButton.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });
}
