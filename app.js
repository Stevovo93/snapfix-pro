// =============================================================
// app.js - the brain of the main page (index.html)
// Add equipment, show the list, dashboard, search, backup.
// (helpers like dueText, savePhoto, loadList live in shared.js)
// =============================================================


// ----- 1. GRAB THE PARTS OF THE PAGE WE NEED -----
const saveButton = document.getElementById("save-button");
const nameBox = document.getElementById("equipment-name");
const modelNumberBox = document.getElementById("model-number");
const installDateBox = document.getElementById("install-date");
const propertyBox = document.getElementById("property");
const unitBox = document.getElementById("unit");
const roomBox = document.getElementById("room");
const warrantyBox = document.getElementById("warranty");
const locationDetails = document.getElementById("location-details");
const photoBox = document.getElementById("photo");
const photoPreview = document.getElementById("photo-preview");
const listArea = document.getElementById("equipment-list");
const searchBox = document.getElementById("search");
const summaryArea = document.getElementById("summary");
const filterNote = document.getElementById("filter-note");
const viewListButton = document.getElementById("view-list");
const viewPropertyButton = document.getElementById("view-property");

let equipmentlist = loadList(); // the saved equipment (from shared.js)
let photoData = ""; // the new item's shrunk photo, until it's saved
let filter = "all"; // "all", "overdue", "soon" or "warranty" (set by the dashboard)
let view = localStorage.getItem("snapfix-view") || "list"; // "list" or "property"
if (!IS_PRO) {
    view = "list"; // grouping is a Pro feature
}


// ----- 2. DASHBOARD (Pro) -----
// counts that matter to a busy property manager, e.g. "2 overdue"
function showSummary() {
    if (!IS_PRO) {
        return;
    }
    let overdue = 0;
    let soon = 0;
    let warrantySoon = 0;
    let spentThisYear = 0;
    const year = new Date().getFullYear();

    equipmentlist.forEach(function(item) {
        if (item.nextService) {
            const days = daysUntil(item.nextService);
            if (days < 0) {
                overdue = overdue + 1;
            } else if (days <= 14) {
                soon = soon + 1;
            }
        }
        if (item.warranty) {
            const days = daysUntil(item.warranty);
            if (days >= 0 && days <= 60) {
                warrantySoon = warrantySoon + 1;
            }
        }
        spentThisYear = spentThisYear + totalCost(item.services, year);
    });

    summaryArea.innerHTML = "";
    // one little tile per number; tapping some of them filters the list
    function tile(number, words, filterName, extraClass) {
        const box = document.createElement("button");
        box.type = "button";
        box.className = "tile " + (extraClass || "");
        if (filter === filterName) {
            box.classList.add("active");
        }
        const big = document.createElement("b");
        big.textContent = number;
        const small = document.createElement("span");
        small.textContent = words;
        box.appendChild(big);
        box.appendChild(small);
        if (filterName) {
            box.addEventListener("click", function() {
                filter = (filter === filterName) ? "all" : filterName; // tap again to undo
                showSummary();
                showList();
            });
        } else {
            box.disabled = true; // just information
        }
        summaryArea.appendChild(box);
    }
    tile(equipmentlist.length, "items", "all");
    tile(overdue, "overdue", "overdue", overdue > 0 ? "red" : "");
    tile(soon, "due in 2 weeks", "soon", soon > 0 ? "yellow" : "");
    tile(warrantySoon, "warranty ending", "warranty", "");
    tile(money(spentThisYear), "spent in " + year, null, "wide");
}


// ----- 3. ONE CARD FOR ONE PIECE OF EQUIPMENT -----
function makeCard(item, index) {
    const card = document.createElement("li");
    card.className = "equipment-card";

    // the photo on the left (or a placeholder)
    const thumb = document.createElement("img");
    thumb.className = "card-thumb";
    thumb.alt = "";
    card.appendChild(thumb);
    showStoredPhoto(thumb, item.photoId || item.photo);
    if (!item.photoId && !item.photo) {
        thumb.style.display = "";
        thumb.classList.add("no-photo");
    }

    // the words on the right
    const body = document.createElement("div");
    body.className = "card-body";

    const title = document.createElement("div");
    title.className = "card-title";
    title.textContent = item.name;
    body.appendChild(title);

    const place = locationText(item);
    const sub = document.createElement("div");
    sub.className = "card-sub";
    sub.textContent = (place ? place + " · " : "") + "Model " + item.modelNumber;
    body.appendChild(sub);

    // little coloured labels: service due, warranty
    const chips = document.createElement("div");
    chips.className = "chips";
    if (item.nextService) {
        const chip = document.createElement("span");
        const days = daysUntil(item.nextService);
        chip.className = "chip " + (days < 0 ? "red" : (days <= 14 ? "yellow" : ""));
        chip.textContent = "Service " + dueText(item.nextService);
        chips.appendChild(chip);
    }
    if (IS_PRO && item.warranty) {
        const chip = document.createElement("span");
        const days = daysUntil(item.warranty);
        chip.className = "chip " + (days < 0 ? "grey" : (days <= 60 ? "yellow" : "blue"));
        chip.textContent = warrantyText(item.warranty);
        chips.appendChild(chip);
    }
    if (chips.children.length > 0) {
        body.appendChild(chips);
    }
    card.appendChild(body);

    // tap the card to open it on the Maintenance page
    card.addEventListener("click", function() {
        window.location.href = "maintenance.html#" + index;
    });
    return card;
}


// ----- 4. SHOW THE LIST -----
// does an item pass the search and the dashboard filter?
function passes(item, search) {
    const allText = (item.name + " " + item.modelNumber + " " + locationText(item)).toLowerCase();
    if (!allText.includes(search)) {
        return false;
    }
    if (filter === "overdue") {
        return Boolean(item.nextService) && daysUntil(item.nextService) < 0;
    }
    if (filter === "soon") {
        return Boolean(item.nextService) && daysUntil(item.nextService) >= 0 && daysUntil(item.nextService) <= 14;
    }
    if (filter === "warranty") {
        return Boolean(item.warranty) && daysUntil(item.warranty) >= 0 && daysUntil(item.warranty) <= 60;
    }
    return true;
}

function showList() {
    listArea.innerHTML = "";
    const search = searchBox.value.toLowerCase();

    // which items to show (keeping their real position in the list, for the links)
    const shown = [];
    equipmentlist.forEach(function(item, index) {
        if (passes(item, search)) {
            shown.push({ item: item, index: index });
        }
    });

    // say when the dashboard is filtering the list
    filterNote.innerHTML = "";
    if (filter !== "all") {
        const words = { overdue: "overdue", soon: "due in the next 2 weeks", warranty: "with warranty ending soon" };
        filterNote.textContent = "Showing only equipment " + words[filter] + ". ";
        const clear = document.createElement("button");
        clear.type = "button";
        clear.className = "link-button";
        clear.textContent = "Show all";
        clear.addEventListener("click", function() {
            filter = "all";
            showSummary();
            showList();
        });
        filterNote.appendChild(clear);
    }

    if (equipmentlist.length === 0) {
        listArea.innerHTML = "<p class='empty'>No equipment yet. Add your first one above and tap Snap.</p>";
        return;
    }
    if (shown.length === 0) {
        listArea.innerHTML = "<p class='empty'>No equipment matches.</p>";
        return;
    }

    if (view === "list") {
        // overdue first, then due soonest, then the rest
        shown.sort(function(a, b) {
            const aDays = a.item.nextService ? daysUntil(a.item.nextService) : 99999;
            const bDays = b.item.nextService ? daysUntil(b.item.nextService) : 99999;
            return aDays - bDays;
        });
        shown.forEach(function(entry) {
            listArea.appendChild(makeCard(entry.item, entry.index));
        });
        return;
    }

    // BY PROPERTY: one heading per address, with its equipment underneath
    const groups = {}; // { "123 Main Street": [ ... ], ... }
    shown.forEach(function(entry) {
        const key = entry.item.property || "No address";
        if (!groups[key]) {
            groups[key] = [];
        }
        groups[key].push(entry);
    });
    Object.keys(groups).sort().forEach(function(property) {
        const entries = groups[property];
        const heading = document.createElement("li");
        heading.className = "group-heading";

        const name = document.createElement("span");
        name.textContent = property + " (" + entries.length + ")";
        heading.appendChild(name);

        // a report for the whole property
        if (property !== "No address") {
            const report = document.createElement("a");
            report.className = "small-link";
            report.href = "report.html#property=" + encodeURIComponent(property);
            report.textContent = "Report";
            heading.appendChild(report);
        }
        listArea.appendChild(heading);

        // inside a property: sort by unit, then name
        entries.sort(function(a, b) {
            return ((a.item.unit || "") + a.item.name).localeCompare((b.item.unit || "") + b.item.name, undefined, { numeric: true });
        });
        entries.forEach(function(entry) {
            listArea.appendChild(makeCard(entry.item, entry.index));
        });
    });
}

// List / By property buttons
function setView(newView) {
    view = newView;
    localStorage.setItem("snapfix-view", view); // remember it for next time
    viewListButton.classList.toggle("active", view === "list");
    viewPropertyButton.classList.toggle("active", view === "property");
    showList();
}
viewListButton.addEventListener("click", function() { setView("list"); });
viewPropertyButton.addEventListener("click", function() { setView("property"); });
viewListButton.classList.toggle("active", view === "list");
viewPropertyButton.classList.toggle("active", view === "property");

searchBox.addEventListener("input", showList); // filter as you type


// suggest addresses that were used before (saves typing the same street 50 times)
function fillPropertySuggestions() {
    const datalist = document.getElementById("property-list");
    datalist.innerHTML = "";
    const seen = [];
    equipmentlist.forEach(function(item) {
        if (item.property && seen.indexOf(item.property) === -1) {
            seen.push(item.property);
            const option = document.createElement("option");
            option.value = item.property;
            datalist.appendChild(option);
        }
    });
}


// ----- 5. START: move old photos, then draw everything -----
showSummary();
showList();
fillPropertySuggestions();

movePhotosToBigStorage().then(function(moved) {
    if (moved) {
        equipmentlist = loadList(); // photos were moved, so load the updated list
        showList();
    }
}).catch(function() {
    // photo storage not available: the old photos just stay where they are
});


// ----- 6. PHOTO FOR A NEW ITEM -----
photoBox.addEventListener("change", function() {
    const file = photoBox.files[0];
    if (!file) {
        return;
    }
    shrinkPhoto(file).then(function(small) {
        photoData = small;
        photoPreview.src = photoData;
        photoPreview.style.display = "block";
    });
});


// ----- 7. SCAN THE LABEL FOR THE MODEL NUMBER (Pro) -----
const scanPhotoBox = document.getElementById("scan-photo");
scanPhotoBox.addEventListener("change", function() {
    const file = scanPhotoBox.files[0];
    if (!file) {
        return;
    }
    scanLabel(file, function(model) {
        modelNumberBox.value = model; // fill in the chosen guess
    });
    scanPhotoBox.value = ""; // so the same photo can be scanned again
});


// ----- 8. WHAT HAPPENS WHEN "SNAP" IS TAPPED -----
saveButton.addEventListener("click", function() {
    if (nameBox.value === "") {
        alert("Please enter the equipment name.");
        return;
    }
    if (installDateBox.value === "") {
        alert("Please enter the install date.");
        return;
    }
    // the free version holds up to 10 items
    if (!IS_PRO && equipmentlist.length >= FREE_LIMIT) {
        alert("The free version holds up to " + FREE_LIMIT + " items. Get Snap and Fix Pro for unlimited equipment.");
        return;
    }

    const equipment = {
        name: nameBox.value.trim(),
        modelNumber: modelNumberBox.value.trim() || "unknown",
        installDate: installDateBox.value,
        property: propertyBox.value.trim(),
        unit: unitBox.value.trim(),
        room: roomBox.value.trim(),
        warranty: warrantyBox.value
    };

    saveButton.disabled = true; // stop double taps while saving

    // save the photo first (if there is one), then the item
    let photoJob = Promise.resolve();
    if (photoData) {
        const id = newPhotoId();
        photoJob = savePhoto(id, photoData).then(function() {
            equipment.photoId = id;
        });
    }
    photoJob.then(function() {
        equipmentlist.push(equipment);
        saveList(equipmentlist);

        // empty the form, ready for the next one.
        // The address and warranty stay, because you often add
        // several things at the same property in a row.
        nameBox.value = "";
        modelNumberBox.value = "";
        installDateBox.value = "";
        roomBox.value = "";
        photoBox.value = "";
        photoPreview.removeAttribute("src");
        photoPreview.style.display = "none";
        photoData = "";

        showSummary();
        showList();
        fillPropertySuggestions();
        saveButton.disabled = false;
    }).catch(function() {
        alert("Sorry, the photo couldn't be saved. The phone might be full.");
        saveButton.disabled = false;
    });
});


// ----- 9. BACKUP & RESTORE (Pro) -----
const backupButton = document.getElementById("backup-button");
const restoreFile = document.getElementById("restore-file");
const backupStatus = document.getElementById("backup-status");

// put everything in one file and download it
backupButton.addEventListener("click", function() {
    backupStatus.textContent = "Making the backup...";
    getAllPhotos().then(function(photos) {
        const backup = {
            app: "snapfix",
            version: 1,
            made: new Date().toISOString(),
            equipmentlist: loadList(),
            photos: photos
        };
        const file = new Blob([JSON.stringify(backup)], { type: "application/json" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = "snapfix-backup-" + todayText() + ".json";
        document.body.appendChild(link);
        link.click(); // start the download
        link.remove();
        backupStatus.textContent = "Backup saved to your downloads (" + backup.equipmentlist.length + " items).";
    });
});

// read a backup file and put everything back
restoreFile.addEventListener("change", function() {
    const file = restoreFile.files[0];
    if (!file) {
        return;
    }
    const reader = new FileReader();
    reader.onload = function() {
        let backup;
        try {
            backup = JSON.parse(reader.result);
        } catch (error) {
            alert("That file isn't a Snap and Fix backup.");
            return;
        }
        if (!backup || backup.app !== "snapfix" || !Array.isArray(backup.equipmentlist)) {
            alert("That file isn't a Snap and Fix backup.");
            return;
        }
        if (!confirm("Restore " + backup.equipmentlist.length + " items from this backup? Everything on this phone now will be replaced.")) {
            return;
        }
        backupStatus.textContent = "Restoring...";
        clearAllPhotos().then(function() {
            const jobs = Object.keys(backup.photos || {}).map(function(id) {
                return savePhoto(id, backup.photos[id]);
            });
            return Promise.all(jobs);
        }).then(function() {
            saveList(backup.equipmentlist);
            alert("Backup restored.");
            window.location.reload();
        });
    };
    reader.readAsText(file);
    restoreFile.value = "";
});
