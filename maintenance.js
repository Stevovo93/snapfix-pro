// =============================================================
// maintenance.js - the brain of the Maintenance page
// Pick equipment, log services (with photos), see the history
// and costs, edit / replace / delete, and get help.
// (helpers like dueText, savePhoto, loadList live in shared.js)
// =============================================================


// ----- 1. LOAD THE SAVED EQUIPMENT -----
let equipmentlist = loadList();
const equipmentSelect = document.getElementById("equipment-select");

// the item picked in the drop-down (or undefined if there's none)
function chosenItem() {
    return equipmentlist[equipmentSelect.value];
}


// ----- 2. FILL THE DROP-DOWN -----
function fillDropDown() {
    equipmentSelect.innerHTML = "";
    if (equipmentlist.length === 0) {
        const option = document.createElement("option");
        option.textContent = "No equipment yet - add some on the main page";
        option.value = "";
        equipmentSelect.appendChild(option);
        return;
    }
    equipmentlist.forEach(function(item, index) {
        const option = document.createElement("option");
        option.value = index;
        option.textContent = optionText(item);
        equipmentSelect.appendChild(option);
    });
    // if we came here by tapping a card on the main page, pick that item
    const pickedIndex = window.location.hash.replace("#", "");
    if (pickedIndex !== "" && equipmentlist[pickedIndex]) {
        equipmentSelect.value = pickedIndex;
    }
}


// ----- 3. THE TOP: PHOTO, DUE TAG, WARRANTY TAG, REPORT LINK -----
const equipmentPhoto = document.getElementById("equipment-photo");
const nextDueText = document.getElementById("next-due");
const warrantyTag = document.getElementById("warranty-tag");
const reportLink = document.getElementById("report-link");

function showTop() {
    const chosen = chosenItem();
    showStoredPhoto(equipmentPhoto, chosen ? (chosen.photoId || chosen.photo) : "");

    nextDueText.textContent = (chosen && chosen.nextService) ? "Next service " + dueText(chosen.nextService) : "";
    nextDueText.classList.toggle("overdue", Boolean(chosen && chosen.nextService && daysUntil(chosen.nextService) < 0));

    warrantyTag.textContent = (IS_PRO && chosen && chosen.warranty) ? warrantyText(chosen.warranty) : "";

    reportLink.href = "report.html#item=" + equipmentSelect.value;
    reportLink.style.display = chosen ? "" : "none";
}

// tap the big photo to see it full size
equipmentPhoto.addEventListener("click", function() {
    if (equipmentPhoto.src) {
        openPhotoViewer(equipmentPhoto.src);
    }
});


// ----- 4. SERVICE HISTORY -----
const historyArea = document.getElementById("service-history");
const costSummary = document.getElementById("cost-summary");

// a row of small photos (before / after / receipt) - tap one to see it big
function makePhotoRow(photos) {
    const row = document.createElement("div");
    row.className = "photo-row";
    ["before", "after", "receipt"].forEach(function(kind) {
        if (!photos || !photos[kind]) {
            return;
        }
        const box = document.createElement("figure");
        const img = document.createElement("img");
        img.alt = kind;
        showStoredPhoto(img, photos[kind]);
        img.addEventListener("click", function(event) {
            event.stopPropagation(); // don't close the card
            openPhotoViewer(img.src);
        });
        const caption = document.createElement("figcaption");
        caption.textContent = kind.charAt(0).toUpperCase() + kind.slice(1); // "before" -> "Before"
        box.appendChild(img);
        box.appendChild(caption);
        row.appendChild(box);
    });
    return row;
}

// the words under a service when it's opened
function serviceDetailLines(service) {
    const lines = [];
    if (service.next) {
        lines.push("Next service due: " + service.next);
    }
    if (service.who) {
        lines.push("Done by: " + service.who);
    }
    if (service.parts) {
        lines.push("Parts used: " + service.parts);
    }
    if (service.extra) {
        lines.push("Notes: " + service.extra);
    }
    return lines;
}

function showHistory() {
    historyArea.innerHTML = "";
    costSummary.textContent = "";
    const chosen = chosenItem();
    if (!chosen || !chosen.services || chosen.services.length === 0) {
        historyArea.innerHTML = "<p class='empty'>No services logged yet.</p>";
        return;
    }

    // totals (Pro)
    const year = new Date().getFullYear();
    costSummary.textContent = chosen.services.length + " services · " +
        money(totalCost(chosen.services)) + " total · " +
        money(totalCost(chosen.services, year)) + " in " + year;

    // newest first, but remember each one's real position for edit / delete
    const order = chosen.services.map(function(service, index) {
        return { service: service, index: index };
    });
    order.sort(function(a, b) {
        return String(b.service.date).localeCompare(String(a.service.date));
    });

    order.forEach(function(entry) {
        const service = entry.service;
        const index = entry.index;
        const row = document.createElement("li");
        row.className = "service-card";

        // the top line: date, notes, cost
        const top = document.createElement("div");
        top.className = "service-top";
        const words = document.createElement("span");
        words.textContent = (service.date || "No date") + " - " + service.notes;
        const price = document.createElement("b");
        price.textContent = service.cost ? money(service.cost) : "";
        top.appendChild(words);
        top.appendChild(price);
        row.appendChild(top);

        // a small camera mark if it has photos
        const photoCount = service.photos ? Object.keys(service.photos).filter(function(k) { return service.photos[k]; }).length : 0;
        if (photoCount > 0) {
            const mark = document.createElement("small");
            mark.className = "card-sub";
            mark.textContent = "📷 " + photoCount + " photo" + (photoCount > 1 ? "s" : "");
            row.appendChild(mark);
        }

        // the details, hidden until the card is tapped
        const info = document.createElement("div");
        info.className = "service-info";
        info.style.display = "none";
        const lines = serviceDetailLines(service);
        if (lines.length > 0) {
            const text = document.createElement("p");
            text.textContent = lines.join("\n");
            info.appendChild(text);
        }
        if (photoCount > 0) {
            info.appendChild(makePhotoRow(service.photos));
        }

        const buttons = document.createElement("div");
        buttons.className = "two-boxes";
        const editButton = document.createElement("button");
        editButton.textContent = "Edit";
        editButton.className = "edit-service";
        editButton.addEventListener("click", function(event) {
            event.stopPropagation();
            startEditService(index);
        });
        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-service";
        deleteButton.addEventListener("click", function(event) {
            event.stopPropagation();
            if (!confirm("Delete this service record?")) {
                return;
            }
            const removed = chosen.services.splice(index, 1)[0];
            // tidy up its photos too
            Object.values(removed.photos || {}).forEach(deletePhoto);
            updateNextService(chosen);
            saveList(equipmentlist);
            cancelEditService();
            showAll();
        });
        buttons.appendChild(editButton);
        buttons.appendChild(deleteButton);
        info.appendChild(buttons);
        row.appendChild(info);

        // tap to open / close
        row.addEventListener("click", function() {
            info.style.display = (info.style.display === "none") ? "block" : "none";
        });
        historyArea.appendChild(row);
    });
}


// ----- 5. REPLACED UNITS -----
const replacedArea = document.getElementById("replaced-area");
const replacedList = document.getElementById("replaced-list");

function showReplaced() {
    replacedList.innerHTML = "";
    const chosen = chosenItem();
    if (!chosen || !chosen.replacedUnits || chosen.replacedUnits.length === 0) {
        replacedArea.style.display = "none";
        return;
    }
    replacedArea.style.display = "block";

    // newest replaced unit first
    chosen.replacedUnits.slice().reverse().forEach(function(old) {
        const services = old.services || [];
        const row = document.createElement("li");
        row.className = "service-card";
        const top = document.createElement("div");
        top.className = "service-top";
        const words = document.createElement("span");
        words.textContent = old.name + " (" + old.modelNumber + ")";
        const spent = document.createElement("b");
        spent.textContent = money(totalCost(services));
        top.appendChild(words);
        top.appendChild(spent);
        row.appendChild(top);
        const sub = document.createElement("small");
        sub.className = "card-sub";
        sub.textContent = old.installDate + " to " + old.replacedOn + " · " + services.length + " services";
        row.appendChild(sub);

        const info = document.createElement("div");
        info.className = "service-info";
        info.style.display = "none";
        if (old.photoId) {
            const img = document.createElement("img");
            img.className = "old-photo";
            showStoredPhoto(img, old.photoId);
            info.appendChild(img);
        }
        const text = document.createElement("p");
        text.textContent = services.length === 0 ? "No services were logged for this unit." :
            services.map(function(s) {
                return s.date + " - " + s.notes + (s.cost ? " - " + money(s.cost) : "");
            }).join("\n");
        info.appendChild(text);
        row.appendChild(info);

        row.addEventListener("click", function() {
            info.style.display = (info.style.display === "none") ? "block" : "none";
        });
        replacedList.appendChild(row);
    });
}

// redraw everything about the chosen item
function showAll() {
    showTop();
    showHistory();
    showReplaced();
    fillWhoSuggestions();
}


// ----- 6. LOG A SERVICE -----
const serviceDateBox = document.getElementById("service-date");
const serviceNotesBox = document.getElementById("service-notes");
const costBox = document.getElementById("cost");
const nextServiceBox = document.getElementById("next-service");
const moreDetails = document.getElementById("more-details");
const serviceWhoBox = document.getElementById("service-who");
const servicePartsBox = document.getElementById("service-parts");
const serviceExtraBox = document.getElementById("service-extra");
const saveServiceButton = document.getElementById("save-service");
const cancelEditButton = document.getElementById("cancel-edit-service");
const serviceHeading = document.getElementById("service-heading");

let editingIndex = -1; // which service is being edited (-1 = adding a new one)

// SERVICE PHOTOS: the three slots
const photoKinds = ["before", "after", "receipt"];
let slotPhotos = {}; // what each slot shows now: { before: "data:..." or an id, ... }
let slotChanged = {}; // which slots got a NEW photo since the form was filled

function setSlotPreview(kind, dataUrl) {
    const img = document.getElementById("preview-" + kind);
    if (dataUrl) {
        img.src = dataUrl;
        img.parentElement.classList.add("has-photo");
    } else {
        img.removeAttribute("src");
        img.parentElement.classList.remove("has-photo");
    }
}

photoKinds.forEach(function(kind) {
    const input = document.getElementById("photo-" + kind);
    input.addEventListener("change", function() {
        const file = input.files[0];
        if (!file) {
            return;
        }
        shrinkPhoto(file).then(function(small) {
            slotPhotos[kind] = small;
            slotChanged[kind] = true;
            setSlotPreview(kind, small);
        });
        input.value = "";
    });
});

// quick "+3 months / +6 months / +1 year" buttons for the next service date
document.querySelectorAll(".quick-dates button").forEach(function(button) {
    button.addEventListener("click", function() {
        const start = serviceDateBox.value ? new Date(serviceDateBox.value + "T00:00") : new Date();
        start.setMonth(start.getMonth() + Number(button.dataset.months));
        const month = String(start.getMonth() + 1).padStart(2, "0");
        const day = String(start.getDate()).padStart(2, "0");
        nextServiceBox.value = start.getFullYear() + "-" + month + "-" + day;
    });
});

// suggest people / companies that were used before
function fillWhoSuggestions() {
    const datalist = document.getElementById("who-list");
    datalist.innerHTML = "";
    const seen = [];
    equipmentlist.forEach(function(item) {
        (item.services || []).forEach(function(service) {
            if (service.who && seen.indexOf(service.who) === -1) {
                seen.push(service.who);
                const option = document.createElement("option");
                option.value = service.who;
                datalist.appendChild(option);
            }
        });
    });
}

// set the item's reminder from its newest service (or remove it)
function updateNextService(chosen) {
    const last = chosen.services[chosen.services.length - 1];
    if (last && last.next) {
        chosen.nextService = last.next;
    } else {
        delete chosen.nextService;
    }
}

function clearServiceForm() {
    serviceDateBox.value = todayText(); // most services are logged on the day
    serviceNotesBox.value = "";
    costBox.value = "";
    nextServiceBox.value = "";
    serviceWhoBox.value = "";
    servicePartsBox.value = "";
    serviceExtraBox.value = "";
    moreDetails.open = false;
    slotPhotos = {};
    slotChanged = {};
    photoKinds.forEach(function(kind) {
        setSlotPreview(kind, "");
    });
}

function startEditService(index) {
    const service = chosenItem().services[index];
    editingIndex = index;
    serviceDateBox.value = service.date;
    serviceNotesBox.value = service.notes;
    costBox.value = service.cost;
    nextServiceBox.value = service.next || "";
    serviceWhoBox.value = service.who || "";
    servicePartsBox.value = service.parts || "";
    serviceExtraBox.value = service.extra || "";

    // show the photos it already has
    slotPhotos = {};
    slotChanged = {};
    photoKinds.forEach(function(kind) {
        const id = service.photos ? service.photos[kind] : "";
        slotPhotos[kind] = id || "";
        setSlotPreview(kind, "");
        if (id) {
            getPhoto(id).then(function(dataUrl) {
                setSlotPreview(kind, dataUrl);
            });
        }
    });
    const hasPhotos = photoKinds.some(function(kind) { return slotPhotos[kind]; });
    moreDetails.open = Boolean(service.who || service.parts || service.extra || hasPhotos);

    saveServiceButton.textContent = "Update Service Record";
    serviceHeading.textContent = "Edit service";
    cancelEditButton.style.display = "block";
    serviceHeading.scrollIntoView({ behavior: "smooth", block: "start" });
}

function cancelEditService() {
    editingIndex = -1;
    clearServiceForm();
    saveServiceButton.textContent = "Save Service Record";
    serviceHeading.textContent = "Log a service";
    cancelEditButton.style.display = "none";
}
cancelEditButton.addEventListener("click", cancelEditService);

saveServiceButton.addEventListener("click", function() {
    const chosen = chosenItem();
    if (!chosen) {
        alert("Please add some equipment first");
        return;
    }
    if (serviceNotesBox.value.trim() === "") {
        alert("Please say what was done during the service");
        return;
    }

    const oldService = editingIndex === -1 ? null : chosen.services[editingIndex];
    const oldPhotos = (oldService && oldService.photos) || {};

    saveServiceButton.disabled = true; // stop double taps while saving

    // save any new photos first, and work out the photo ids for this service
    const photos = {};
    const jobs = [];
    photoKinds.forEach(function(kind) {
        if (slotChanged[kind]) {
            const id = newPhotoId();
            photos[kind] = id;
            jobs.push(savePhoto(id, slotPhotos[kind]));
            if (oldPhotos[kind]) {
                jobs.push(deletePhoto(oldPhotos[kind])); // the old photo isn't needed any more
            }
        } else if (oldPhotos[kind]) {
            photos[kind] = oldPhotos[kind]; // keep the photo it already had
        }
    });

    Promise.all(jobs).then(function() {
        const service = {
            date: serviceDateBox.value,
            notes: serviceNotesBox.value.trim(),
            cost: costBox.value,
            next: nextServiceBox.value,
            who: serviceWhoBox.value.trim(),
            parts: servicePartsBox.value.trim(),
            extra: serviceExtraBox.value.trim(),
            photos: photos
        };
        if (!chosen.services) {
            chosen.services = [];
        }
        if (editingIndex === -1) {
            chosen.services.push(service);
        } else {
            chosen.services[editingIndex] = service;
        }
        // keep the services in date order, so "newest" really is the newest
        chosen.services.sort(function(a, b) {
            return String(a.date).localeCompare(String(b.date));
        });
        updateNextService(chosen);
        saveList(equipmentlist);

        const wasEditing = editingIndex !== -1;
        cancelEditService();
        showAll();
        saveServiceButton.disabled = false;
        alert(wasEditing ? "Service updated." : "Service saved for " + chosen.name + ".");
    }).catch(function() {
        saveServiceButton.disabled = false;
        alert("Sorry, the photos couldn't be saved. The phone might be full.");
    });
});


// ----- 7. FIND A FIX / USER MANUAL -----
const problemBox = document.getElementById("problem");

document.getElementById("find-videos").addEventListener("click", function() {
    const chosen = chosenItem();
    if (!chosen) {
        alert("Please add some equipment first");
        return;
    }
    const model = chosen.modelNumber === "unknown" ? "" : chosen.modelNumber;
    const search = chosen.name + " " + model + " " + problemBox.value;
    window.open("https://www.google.com/search?q=" + encodeURIComponent(search), "_blank");
});

document.getElementById("find-manual").addEventListener("click", function() {
    const chosen = chosenItem();
    if (!chosen) {
        alert("Please add some equipment first");
        return;
    }
    const model = chosen.modelNumber.replace("#", "");
    let search;
    if (model === "" || model.toLowerCase() === "unknown") {
        search = chosen.name + " user manual";
    } else {
        search = model + " user manual filetype:pdf";
    }
    window.open("https://www.google.com/search?q=" + encodeURIComponent(search), "_blank");
});


// ----- 8. EDIT EQUIPMENT (one panel: edit, replace, delete) -----
const openEditButton = document.getElementById("open-edit");
const editPanel = document.getElementById("edit-panel");
const editNameBox = document.getElementById("edit-name");
const editModelBox = document.getElementById("edit-model");
const editDateBox = document.getElementById("edit-date");
const editPropertyBox = document.getElementById("edit-property");
const editUnitBox = document.getElementById("edit-unit");
const editRoomBox = document.getElementById("edit-room");
const editWarrantyBox = document.getElementById("edit-warranty");
const editPhotoBox = document.getElementById("edit-photo");
const editPhotoPreview = document.getElementById("edit-photo-preview");
const replaceCheck = document.getElementById("replace-check");
const saveEditButton = document.getElementById("save-edit");
let editPhotoData = null; // null = "the photo wasn't changed"

openEditButton.addEventListener("click", function() {
    if (!chosenItem()) {
        alert("Please add some equipment first");
        return;
    }
    if (editPanel.style.display === "block") {
        editPanel.style.display = "none";
    } else {
        fillEdit();
        editPanel.style.display = "block";
    }
});

function fillEdit() {
    const chosen = chosenItem();
    if (!chosen) {
        return;
    }
    editNameBox.value = chosen.name;
    editModelBox.value = chosen.modelNumber;
    editDateBox.value = chosen.installDate;
    editPropertyBox.value = chosen.property || "";
    editUnitBox.value = chosen.unit || "";
    editRoomBox.value = chosen.room || "";
    editWarrantyBox.value = chosen.warranty || "";
    editPhotoBox.value = "";
    editPhotoData = null;
    showStoredPhoto(editPhotoPreview, chosen.photoId);
    replaceCheck.checked = false;
}

editPhotoBox.addEventListener("change", function() {
    const file = editPhotoBox.files[0];
    if (!file) {
        return;
    }
    shrinkPhoto(file).then(function(small) {
        editPhotoData = small;
        editPhotoPreview.src = small;
        editPhotoPreview.style.display = "block";
    });
});

// scan the label while editing (Pro)
const editScanPhoto = document.getElementById("edit-scan-photo");
editScanPhoto.addEventListener("change", function() {
    const file = editScanPhoto.files[0];
    if (!file) {
        return;
    }
    scanLabel(file, function(model) {
        editModelBox.value = model;
    });
    editScanPhoto.value = "";
});

saveEditButton.addEventListener("click", function() {
    const index = equipmentSelect.value;
    const chosen = chosenItem();
    if (!chosen) {
        return;
    }
    if (editNameBox.value.trim() === "") {
        alert("Please enter the equipment name.");
        return;
    }
    if (editDateBox.value === "") {
        alert("Please enter the install date.");
        return;
    }
    if (replaceCheck.checked && editDateBox.value === chosen.installDate) {
        alert("Please change the install date to the day the new one went in.");
        return;
    }

    saveEditButton.disabled = true;
    // save a new photo first (if one was chosen)
    let newPhotoIdValue = null;
    let photoJob = Promise.resolve();
    if (editPhotoData !== null) {
        newPhotoIdValue = newPhotoId();
        photoJob = savePhoto(newPhotoIdValue, editPhotoData);
    }

    photoJob.then(function() {
        if (replaceCheck.checked) {
            // REPLACED: the boxes describe the NEW unit; the old one becomes history
            const oldUnit = {
                name: chosen.name,
                modelNumber: chosen.modelNumber,
                installDate: chosen.installDate,
                replacedOn: editDateBox.value,
                warranty: chosen.warranty,
                services: chosen.services || [],
                photoId: chosen.photoId
            };
            equipmentlist[index] = {
                name: editNameBox.value.trim(),
                modelNumber: editModelBox.value.trim() || "unknown",
                installDate: editDateBox.value,
                property: editPropertyBox.value.trim(),
                unit: editUnitBox.value.trim(),
                room: editRoomBox.value.trim(),
                // a new unit has a new warranty: keep the box only if it was changed
                warranty: editWarrantyBox.value !== chosen.warranty ? editWarrantyBox.value : "",
                photoId: newPhotoIdValue || "", // the old photo was of the old unit
                replacedUnits: (chosen.replacedUnits || []).concat([oldUnit])
            };
            saveList(equipmentlist);
            alert("Replaced. The old one's history is under Replaced units.");
        } else {
            // NORMAL EDIT
            chosen.name = editNameBox.value.trim();
            chosen.modelNumber = editModelBox.value.trim() || "unknown";
            chosen.installDate = editDateBox.value;
            chosen.property = editPropertyBox.value.trim();
            chosen.unit = editUnitBox.value.trim();
            chosen.room = editRoomBox.value.trim();
            chosen.warranty = editWarrantyBox.value;
            if (newPhotoIdValue) {
                deletePhoto(chosen.photoId); // the old photo isn't needed any more
                chosen.photoId = newPhotoIdValue;
            }
            saveList(equipmentlist);
        }
        // redraw: drop-down words, photo, tags, history
        const keep = index;
        fillDropDown();
        equipmentSelect.value = keep;
        editPanel.style.display = "none";
        saveEditButton.disabled = false;
        showAll();
    });
});


// ----- 9. DELETE POP-UP -----
const deletePopup = document.getElementById("delete-popup");

document.getElementById("delete-equipment").addEventListener("click", function() {
    const chosen = chosenItem();
    if (!chosen) {
        return;
    }
    const count = (chosen.services || []).length;
    document.getElementById("delete-title").textContent = "Delete " + chosen.name + "?";
    document.getElementById("delete-text").textContent =
        "This removes it and all " + count + " service records" +
        (chosen.replacedUnits && chosen.replacedUnits.length ? ", plus the history of " + chosen.replacedUnits.length + " replaced units" : "") +
        ". This can't be undone.";
    deletePopup.style.display = "flex";
});

function closeDeletePopup() {
    deletePopup.style.display = "none";
}
document.getElementById("cancel-delete").addEventListener("click", closeDeletePopup);
deletePopup.addEventListener("click", function(event) {
    if (event.target === deletePopup) {
        closeDeletePopup();
    }
});

document.getElementById("confirm-delete").addEventListener("click", function() {
    const removed = equipmentlist.splice(equipmentSelect.value, 1)[0];
    saveList(equipmentlist);
    // tidy up every photo that belonged to it
    function dropPhotosOf(holder) {
        deletePhoto(holder.photoId);
        (holder.services || []).forEach(function(service) {
            Object.values(service.photos || {}).forEach(deletePhoto);
        });
    }
    dropPhotosOf(removed);
    (removed.replacedUnits || []).forEach(dropPhotosOf);
    setTimeout(function() {
        window.location.href = "index.html";
    }, 300); // a moment for the photo clean-up
});


// ----- 10. START -----
addMic("mic-notes", "service-notes");
addMic("mic-extra", "service-extra");
addMic("mic-problem", "problem");

// picking another item: close the edit panel, stop editing a service, redraw
equipmentSelect.addEventListener("change", function() {
    editPanel.style.display = "none";
    cancelEditService();
    history.replaceState(null, "", "#" + equipmentSelect.value); // remember it in the address
    showAll();
});

fillDropDown();
clearServiceForm();
showAll();

movePhotosToBigStorage().then(function(moved) {
    if (moved) {
        equipmentlist = loadList(); // photos were moved, so load the updated list
        showAll();
    }
}).catch(function() {
    // photo storage not available: the old photos just stay where they are
});
