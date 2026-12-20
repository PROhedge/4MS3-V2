
const uploadForm = document.getElementById("galleryUploadForm");

if (uploadForm) {
    const imageInput = document.getElementById("galleryImage");
    const previewContainer = document.getElementById("galleryPreviewContainer");
    const preview = document.getElementById("galleryPreview");
    const uploadMessage = document.getElementById("galleryUploadMessage");
    const uploadButton = document.getElementById("galleryUploadButton");
    const galleryGrid = document.getElementById("galleryGrid");
    const galleryMessage = document.getElementById("galleryMessage");
    const mySubmissions = document.getElementById("myGallerySubmissions");

    let previewUrl = null;

    // IMAGE PREVIEW
    imageInput.addEventListener("change", () => {
        const file = imageInput.files[0];

        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            previewUrl = null;
        }

        if (!file) {
            previewContainer.hidden = true;
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            uploadMessage.textContent = "Image must be smaller than 5 MB.";
            uploadMessage.className = "gallery-error";
            imageInput.value = "";
            previewContainer.hidden = true;
            return;
        }

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            uploadMessage.textContent = "Choose a JPG, PNG or WEBP image.";
            uploadMessage.className = "gallery-error";
            imageInput.value = "";
            previewContainer.hidden = true;
            return;
        }

        previewUrl = URL.createObjectURL(file);
        preview.src = previewUrl;
        previewContainer.hidden = false;

        uploadMessage.textContent = "";
        uploadMessage.className = "";
    });

    // SUBMIT IMAGE
    uploadForm.addEventListener("submit", async event => {
        event.preventDefault();

        const file = imageInput.files[0];

        if (!file) {
            uploadMessage.textContent = "Please choose an image first.";
            uploadMessage.className = "gallery-error";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            uploadMessage.textContent = "Image must be smaller than 5 MB.";
            uploadMessage.className = "gallery-error";
            return;
        }

        const formData = new FormData();
        formData.append("image", file);

        uploadButton.disabled = true;
        uploadButton.textContent = "UPLOADING...";
        uploadMessage.textContent = "Submitting your image...";
        uploadMessage.className = "";

        try {
            const response = await fetch("/api/gallery/upload", {
                method: "POST",
                body: formData
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Upload failed.");
            }

            uploadMessage.textContent =
                "✓ Image submitted! Waiting for admin approval.";
            uploadMessage.className = "gallery-success";

            uploadForm.reset();
            previewContainer.hidden = true;

            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
                previewUrl = null;
            }

            await loadMySubmissions();

        } catch (error) {
            uploadMessage.textContent = error.message;
            uploadMessage.className = "gallery-error";
        } finally {
            uploadButton.disabled = false;
            uploadButton.textContent = "SUBMIT IMAGE";
        }
    });

    // LOAD APPROVED GALLERY
    async function loadGallery() {
        galleryMessage.textContent = "Loading Gallery...";
        galleryGrid.replaceChildren();

        try {
            const response = await fetch("/api/gallery");
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not load Gallery.");
            }

            if (data.images.length === 0) {
                galleryMessage.textContent =
                    "No approved images yet. Be the first to share one!";
                return;
            }

            galleryMessage.textContent =
                `${data.images.length} approved image(s).`;

            data.images.forEach(item => {
                const card = document.createElement("article");
                card.className = "gallery-card";

                const image = document.createElement("img");
                image.src = `/api/gallery/image/${item.id}`;
                image.alt = "Image shared by " + item.full_name;
                image.loading = "lazy";

                const info = document.createElement("div");
                info.className = "gallery-card-info";

                const name = document.createElement("h3");
                name.textContent = item.full_name || "Class member";

                const date = document.createElement("p");
                date.textContent =
                    new Date(item.created_at).toLocaleDateString();

                info.append(name, date);
                card.append(image, info);
                galleryGrid.appendChild(card);
            });

        } catch (error) {
            console.error(error);
            galleryMessage.textContent = error.message;
        }
    }

    // LOAD PERSONAL SUBMISSIONS
    async function loadMySubmissions() {
        mySubmissions.textContent = "Loading your submissions...";

        try {
            const response = await fetch("/api/gallery/mine");
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || "Could not load submissions.");
            }

            mySubmissions.replaceChildren();

            if (data.submissions.length === 0) {
                mySubmissions.textContent = "You haven't submitted any images yet.";
                return;
            }

            data.submissions.forEach(item => {
                const row = document.createElement("div");
                row.className = "my-gallery-item";

                const details = document.createElement("div");

                const title = document.createElement("strong");
                title.textContent = `Submission #${item.id}`;

                const date = document.createElement("p");
                date.textContent =
                    new Date(item.created_at).toLocaleDateString();

                details.append(title, date);

                const status = document.createElement("span");
                status.className = `my-gallery-status ${item.status}`;
                status.textContent = item.status.toUpperCase();

                row.append(details, status);
                mySubmissions.appendChild(row);
            });

        } catch (error) {
            mySubmissions.textContent = error.message;
        }
    }

    // REFRESH
    document.getElementById("refreshGalleryButton").addEventListener(
        "click",
        () => {
            loadGallery();
            loadMySubmissions();
        }
    );

    // LOGOUT
    document.getElementById("logoutButton").addEventListener(
        "click",
        async () => {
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
            }
        }
    );

    loadGallery();
    loadMySubmissions();
}
