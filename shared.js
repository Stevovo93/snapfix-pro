// =============================================================
// shared.js - helpers that EVERY page uses
// (loaded before app.js, maintenance.js and report.js)
// =============================================================


// ----- 1. PRO SWITCH -----
// true  = Snap and Fix Pro (all features, unlimited items)
// false = the free version (Pro features hidden, max 10 items)
const IS_PRO = true;
const FREE_LIMIT = 10; // how many items the free version can hold

// let CSS know which version this is, so it can hide Pro-only parts
document.documentElement.classList.add(IS_PRO ? "is-pro" : "is-free");


// ----- 2. SAVED EQUIPMENT -----
// load the list from the phone (or start with an empty one)
function loadList() {
    return JSON.parse(localStorage.getItem("equipmentlist")) || [];
}

// save the list back to the phone (as text)
function saveList(list) {
    localStorage.setItem("equipmentlist", JSON.stringify(list));
}


// ----- 3. DATES AND WORDS -----
// how many days from today until a date (negative = in the past)
function daysUntil(dateText) {
    const date = new Date(dateText + "T00:00"); // the date, at midnight
    const today = new Date();
    today.setHours(0, 0, 0, 0); // today, at midnight
    return Math.round((date - today) / 86400000); // 86400000 = milliseconds in one day
}

// "due in 12 days", "due TODAY", "OVERDUE by 3 days"
function dueText(dateText) {
    const days = daysUntil(dateText);
    if (days > 1) {
        return "due in " + days + " days";
    } else if (days === 1) {
        return "due tomorrow";
    } else if (days === 0) {
        return "due TODAY";
    } else {
        return "OVERDUE by " + (-days) + " days";
    }
}

// "Warranty until 2028-05-01", "Warranty ends in 40 days", "Warranty expired"
function warrantyText(dateText) {
    const days = daysUntil(dateText);
    if (days < 0) {
        return "Warranty expired " + dateText;
    } else if (days <= 60) {
        return "Warranty ends in " + days + " days";
    } else {
        return "Warranty until " + dateText;
    }
}

// join the location parts that were filled in, e.g. "123 Main Street, 1C, Kitchen"
function locationText(item) {
    const parts = [item.property, item.unit, item.room];
    return parts.filter(function(part) {
        return part; // keep only the ones that aren't empty
    }).join(", ");
}

// the words shown in drop-downs, e.g. "Dishwasher (FDPC4221AS) - 123 Main Street, 1C"
function optionText(item) {
    let text = item.name + " (" + item.modelNumber + ")";
    const place = locationText(item);
    if (place) {
        text += " - " + place;
    }
    return text;
}

// turn a number into money, e.g. 1234.5 -> "$1,234.50"
function money(amount) {
    return "$" + Number(amount || 0).toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    });
}

// add up the cost of a list of services
// (if a year is given, only count services from that year)
function totalCost(services, year) {
    let total = 0;
    (services || []).forEach(function(service) {
        if (year && !String(service.date).startsWith(String(year))) {
            return; // a different year, so skip it
        }
        total = total + (Number(service.cost) || 0);
    });
    return total;
}

// today as "2026-12-18"
function todayText() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
}

// a new unique name for a photo, e.g. "p-1734567890123-482"
function newPhotoId() {
    return "p-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
}


// ----- 4. PHOTO STORAGE (IndexedDB) -----
// localStorage only holds about 5 MB, so photos live in IndexedDB instead:
// the phone's bigger storage box. Items just remember the photo's id.
// IndexedDB is "asynchronous": it answers a bit later, so these
// functions return a Promise (a "I'll get back to you" note).

let photoDbPromise = null;

// open (or create) the photo storage box
function openPhotoDb() {
    if (!photoDbPromise) {
        photoDbPromise = new Promise(function(resolve, reject) {
            const request = indexedDB.open("snapfix-photos", 1);
            request.onupgradeneeded = function() {
                request.result.createObjectStore("photos"); // the first time: make the box
            };
            request.onsuccess = function() {
                resolve(request.result);
            };
            request.onerror = function() {
                reject(request.error);
            };
        });
    }
    return photoDbPromise;
}

// save a photo under an id
function savePhoto(id, dataUrl) {
    return openPhotoDb().then(function(db) {
        return new Promise(function(resolve, reject) {
            const tx = db.transaction("photos", "readwrite");
            tx.objectStore("photos").put(dataUrl, id);
            tx.oncomplete = function() { resolve(id); };
            tx.onerror = function() { reject(tx.error); };
        });
    });
}

// get a photo back by its id (gives "" if it isn't there)
function getPhoto(id) {
    if (!id) {
        return Promise.resolve("");
    }
    return openPhotoDb().then(function(db) {
        return new Promise(function(resolve) {
            const request = db.transaction("photos").objectStore("photos").get(id);
            request.onsuccess = function() { resolve(request.result || ""); };
            request.onerror = function() { resolve(""); };
        });
    });
}

// delete a photo by its id
function deletePhoto(id) {
    if (!id) {
        return Promise.resolve();
    }
    return openPhotoDb().then(function(db) {
        return new Promise(function(resolve) {
            const tx = db.transaction("photos", "readwrite");
            tx.objectStore("photos").delete(id);
            tx.oncomplete = function() { resolve(); };
            tx.onerror = function() { resolve(); };
        });
    });
}

// get every photo (for backups): gives { id: photo, id: photo, ... }
function getAllPhotos() {
    return openPhotoDb().then(function(db) {
        return new Promise(function(resolve) {
            const all = {};
            const request = db.transaction("photos").objectStore("photos").openCursor();
            request.onsuccess = function() {
                const cursor = request.result;
                if (cursor) {
                    all[cursor.key] = cursor.value;
                    cursor.continue(); // go to the next photo
                } else {
                    resolve(all); // no more photos
                }
            };
            request.onerror = function() { resolve(all); };
        });
    });
}

// delete every photo (used when restoring a backup)
function clearAllPhotos() {
    return openPhotoDb().then(function(db) {
        return new Promise(function(resolve) {
            const tx = db.transaction("photos", "readwrite");
            tx.objectStore("photos").clear();
            tx.oncomplete = function() { resolve(); };
            tx.onerror = function() { resolve(); };
        });
    });
}

// put a stored photo into an <img> (and hide the img if there's no photo)
function showStoredPhoto(img, id) {
    if (!id) {
        img.removeAttribute("src");
        img.style.display = "none";
        return;
    }
    if (String(id).startsWith("data:")) {
        img.src = id; // an old photo that hasn't been moved yet
        img.style.display = "";
        return;
    }
    getPhoto(id).then(function(dataUrl) {
        if (dataUrl) {
            img.src = dataUrl;
            img.style.display = "";
        } else {
            img.style.display = "none";
        }
    }).catch(function() {
        img.style.display = "none";
    });
}

// shrink a photo file so it doesn't take much space (at most 800 pixels wide)
// gives back the small photo as text, via a Promise
function shrinkPhoto(file, maxWidth) {
    maxWidth = maxWidth || 800;
    return new Promise(function(resolve, reject) {
        const reader = new FileReader();
        reader.onload = function() {
            const picture = new Image();
            picture.onload = function() {
                const scale = Math.min(1, maxWidth / picture.width); // never make it bigger
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(picture.width * scale);
                canvas.height = Math.round(picture.height * scale);
                canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", 0.75)); // 75% quality JPEG
            };
            picture.onerror = reject;
            picture.src = reader.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}


// ----- 5. MOVE OLD PHOTOS INTO THE BIG STORAGE (runs once) -----
// Before Pro, photos were saved inside the equipment list itself.
// This moves them into IndexedDB and leaves just the id behind.
function movePhotosToBigStorage() {
    const list = loadList();
    const jobs = []; // the photos we still need to move
    let changed = false;

    function move(holder) {
        if (holder.photo && String(holder.photo).startsWith("data:")) {
            const id = newPhotoId();
            jobs.push(savePhoto(id, holder.photo));
            holder.photoId = id;
            delete holder.photo;
            changed = true;
        }
    }

    list.forEach(function(item) {
        move(item);
        (item.replacedUnits || []).forEach(move);
    });

    if (!changed) {
        return Promise.resolve(false); // nothing to move
    }
    return Promise.all(jobs).then(function() {
        saveList(list); // only save once every photo is safely moved
        return true;
    });
}


// ----- 6. BIG PHOTO VIEWER (tap a small photo to see it full size) -----
function openPhotoViewer(dataUrl) {
    let viewer = document.getElementById("photo-viewer");
    if (!viewer) {
        // make the viewer the first time it's needed
        viewer = document.createElement("div");
        viewer.id = "photo-viewer";
        const big = document.createElement("img");
        viewer.appendChild(big);
        const hint = document.createElement("p");
        hint.textContent = "Tap anywhere to close";
        viewer.appendChild(hint);
        viewer.addEventListener("click", function() {
            viewer.style.display = "none";
        });
        document.body.appendChild(viewer);
    }
    viewer.querySelector("img").src = dataUrl;
    viewer.style.display = "flex";
}


// ----- 7. SCAN A LABEL (read the model number from a photo) -----
// Uses Tesseract, a free text reader that runs on the phone.
// It's big (about 10 MB), so it only downloads the first time someone scans.
let tesseractLoading = null;

function loadTesseract() {
    if (window.Tesseract) {
        return Promise.resolve();
    }
    if (!tesseractLoading) {
        tesseractLoading = new Promise(function(resolve, reject) {
            const tag = document.createElement("script");
            tag.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
            tag.onload = resolve;
            tag.onerror = function() {
                tesseractLoading = null;
                reject(new Error("download failed"));
            };
            document.head.appendChild(tag);
        });
    }
    return tesseractLoading;
}

// pick out the words on a label that look like a model number
function findModelGuesses(text) {
    const guesses = [];
    function add(word) {
        word = word.replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/gi, "").toUpperCase(); // trim odd symbols off the ends
        if (word.length >= 4 && guesses.indexOf(word) === -1) {
            guesses.push(word);
        }
    }
    // 1. anything written right after "MODEL", "MOD", "M/N" or "MODEL NO"
    const afterModel = /(?:MODEL|MOD|M\/N)\s*(?:NO|NUMBER|#)?[\s.:#\-]*([A-Z0-9][A-Z0-9\-\/.]{2,})/gi;
    let match;
    while ((match = afterModel.exec(text)) !== null) {
        add(match[1]);
    }
    // 2. other words that mix letters AND numbers (model numbers usually do)
    text.split(/\s+/).forEach(function(word) {
        if (/[A-Z]/i.test(word) && /[0-9]/.test(word) && word.length >= 5) {
            add(word);
        }
    });
    return guesses.slice(0, 6); // at most 6 choices
}

// the whole scan: photo in, a chosen model number out (via the pop-up)
// whenDone(modelNumber) is called when the user taps one of the guesses
function scanLabel(file, whenDone) {
    const popup = document.getElementById("scan-popup");
    const status = document.getElementById("scan-status");
    const choices = document.getElementById("scan-choices");
    choices.innerHTML = "";
    status.textContent = "Getting the label reader ready... (the first time takes a while)";
    popup.style.display = "flex";

    loadTesseract()
        .then(function() {
            status.textContent = "Reading the label...";
            return shrinkPhoto(file, 1600); // a bit bigger, so small writing stays sharp
        })
        .then(function(photo) {
            return Tesseract.recognize(photo, "eng");
        })
        .then(function(result) {
            const guesses = findModelGuesses(result.data.text);
            if (guesses.length === 0) {
                status.textContent = "Couldn't find a model number. Try a closer, sharper photo of the label, or type it in.";
                return;
            }
            status.textContent = "Tap the model number:";
            guesses.forEach(function(guess) {
                const choice = document.createElement("button");
                choice.type = "button";
                choice.className = "scan-choice";
                choice.textContent = guess;
                choice.addEventListener("click", function() {
                    whenDone(guess);
                    popup.style.display = "none";
                });
                choices.appendChild(choice);
            });
        })
        .catch(function() {
            status.textContent = "The label reader needs internet the first time. Please try again with signal.";
        });
}

// close the scan pop-up (Cancel button, or tapping the dark part)
function setUpScanPopup() {
    const popup = document.getElementById("scan-popup");
    if (!popup) {
        return;
    }
    document.getElementById("scan-cancel").addEventListener("click", function() {
        popup.style.display = "none";
    });
    popup.addEventListener("click", function(event) {
        if (event.target === popup) {
            popup.style.display = "none";
        }
    });
}
setUpScanPopup();


// ----- 8. MICROPHONE BUTTONS (talk instead of type) -----
// The browser listens and turns your words into text. Nothing is recorded or saved.
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// make one mic button fill in one box
function addMic(buttonId, boxId) {
    const micButton = document.getElementById(buttonId);
    const box = document.getElementById(boxId);
    if (!micButton || !box) {
        return;
    }
    // this browser can't do voice typing, so hide the button
    if (!SpeechRecognition) {
        micButton.style.display = "none";
        return;
    }
    micButton.addEventListener("click", function() {
        const listener = new SpeechRecognition();
        listener.lang = navigator.language || "en-US";
        const startText = box.value; // what was in the box before we started
        // some phones send this several times while you talk, so rebuild from startText each time
        listener.onresult = function(event) {
            const latest = event.results[event.results.length - 1];
            const words = latest[0].transcript.trim();
            box.value = startText === "" ? words : startText + " " + words;
        };
        listener.onerror = function(event) {
            if (event.error === "not-allowed") {
                alert("Please allow the microphone for Snap and Fix to use voice typing.");
            } else if (event.error === "network") {
                alert("Voice typing needs an internet connection.");
            }
        };
        listener.onend = function() {
            micButton.classList.remove("listening");
        };
        micButton.classList.add("listening"); // red while listening
        listener.start();
    });
}


// ----- 9. CAMERA OR GALLERY (ask which one before opening a photo box) -----
// Newer phones jump straight to the gallery, so on phones we ask first:
// "Take a photo" opens the camera, "Choose a saved photo" opens the gallery.
// On a PC there is no camera choice, so the normal file window opens.
function setUpPhotoChoice() {
    const isPhone = window.matchMedia("(pointer: coarse)").matches; // a touch screen
    if (!isPhone) {
        return;
    }

    // make the pop-up once and keep it on the page (hidden)
    const popup = document.createElement("div");
    popup.id = "photo-choice";
    popup.className = "popup-back";
    popup.innerHTML =
        '<div class="popup-box neutral">' +
        '<h3>Add a photo</h3>' +
        '<button type="button" id="choice-camera">Take a photo</button>' +
        '<button type="button" id="choice-gallery" class="outline-button">Choose a saved photo</button>' +
        '<button type="button" id="choice-cancel" class="outline-button">Cancel</button>' +
        '</div>';
    document.body.appendChild(popup);

    let waitingBox = null;  // the photo box the person tapped
    let letItOpen = false;  // true for a moment while we open it ourselves

    function openBox(useCamera) {
        popup.style.display = "none";
        if (useCamera) {
            waitingBox.setAttribute("capture", "environment"); // back camera
        } else {
            waitingBox.removeAttribute("capture");              // gallery
        }
        letItOpen = true;
        waitingBox.click(); // open the camera or the gallery
        letItOpen = false;
    }

    document.getElementById("choice-camera").addEventListener("click", function() {
        openBox(true);
    });
    document.getElementById("choice-gallery").addEventListener("click", function() {
        openBox(false);
    });
    document.getElementById("choice-cancel").addEventListener("click", function() {
        popup.style.display = "none";
    });

    // every photo box on the page (not the backup file box)
    document.querySelectorAll('input[type="file"][accept^="image"]').forEach(function(box) {
        box.addEventListener("click", function(event) {
            if (letItOpen) {
                return; // we opened it from the pop-up, so let it through
            }
            event.preventDefault(); // stop it opening straight away...
            waitingBox = box;
            popup.style.display = "flex"; // ...and ask first
        });
    });
}
setUpPhotoChoice();


// ----- 10. OFFLINE MODE -----
if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js");
}
