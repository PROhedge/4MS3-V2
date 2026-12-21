
const assetsGrid = document.getElementById("assetsGrid");
const assetsMessage = document.getElementById("assetsMessage");
const assetCount = document.getElementById("assetCount");
const assetSearch = document.getElementById("assetSearch");
const refreshAssetsButton = document.getElementById("refreshAssetsButton");

let assets = [];

function getAssetIcon(filename) {
    const extension = filename.split(".").pop().toLowerCase();

    const icons = {
        pdf: "PDF",
        jpg: "IMG",
        jpeg: "IMG",
        png: "IMG",
        webp: "IMG",
        zip: "ZIP",
        docx: "DOC",
        xlsx: "XLS",
        pptx: "PPT"
    };

    return icons[extension] || "FILE";
}

function displayAssets() {
    const search = assetSearch.value.trim().toLowerCase();

    const filteredAssets = assets.filter(asset =>
        asset.title.toLowerCase().includes(search) ||
        asset.original_name.toLowerCase().includes(search)
    );

    assetsGrid.replaceChildren();

    assetCount.textContent =
        `${filteredAssets.length} / ${assets.length} ASSETS`;

    if (filteredAssets.length === 0) {
        assetsMessage.textContent = assets.length === 0
            ? "No assets have been uploaded yet."
            : "No assets match your search.";

        return;
    }

    assetsMessage.textContent = "";

    
filteredAssets.forEach(asset => {
    const card = document.createElement("article");
    card.className = "asset-card";

    const isApk = asset.original_name.toLowerCase().endsWith(".apk");

    if (isApk) {
        card.classList.add("asset-card-apk");
    }

    const icon = document.createElement("div");
    icon.className = "asset-icon";
    icon.textContent = isApk ? "📱" : getAssetIcon(asset.original_name);

    const title = document.createElement("h3");
    title.textContent = asset.title;

    const filename = document.createElement("p");
    filename.className = "asset-filename";
    filename.textContent = asset.original_name;

    const download = document.createElement("a");
    download.className = "asset-download";
    download.href = `/api/assets/download/${asset.id}`;
    download.textContent = isApk ? "↓ DOWNLOAD APP" : "↓ DOWNLOAD";

    if (isApk) {
        const badge = document.createElement("span");
        badge.className = "apk-badge";
        badge.textContent = "ANDROID APPLICATION";

        card.append(icon, badge, title, filename, download);
    } else {
        card.append(icon, title, filename, download);
    }

    assetsGrid.appendChild(card);
});

}

async function loadAssets() {
    assetsMessage.textContent = "Loading assets...";
    assetsGrid.replaceChildren();

    try {
        const response = await fetch("/api/assets");

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Could not load assets.");
        }

        assets = data.assets || [];

        displayAssets();

    } catch (error) {
        console.error("Assets loading error:", error);
        assetsMessage.textContent = error.message;
        assetCount.textContent = "ERROR";
    }
}

assetSearch.addEventListener("input", displayAssets);
refreshAssetsButton.addEventListener("click", loadAssets);

loadAssets();

// MOBILE SIDEBAR
const mobileMenuButton = document.getElementById("mobileMenuButton");
const mobileMenuOverlay = document.getElementById("mobileMenuOverlay");
const sidebar = document.getElementById("sidebar");

function openMobileMenu() {
    sidebar.classList.add("open");
    mobileMenuOverlay.classList.add("active");
}

function closeMobileMenu() {
    sidebar.classList.remove("open");
    mobileMenuOverlay.classList.remove("active");
}

mobileMenuButton.addEventListener("click", openMobileMenu);
mobileMenuOverlay.addEventListener("click", closeMobileMenu);