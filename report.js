// =============================================================
// report.js - builds the maintenance report
// report.html#item=2              -> one piece of equipment
// report.html#property=123%20Main -> everything at one address
// =============================================================

const reportArea = document.getElementById("report");
const equipmentlist = loadList();
const photoJobs = []; // photos still loading (we wait for them before printing)


// ----- 1. WHAT IS THIS REPORT ABOUT? -----
// read "#item=2" or "#property=..." from the address
const hash = window.location.hash.replace("#", "");
const equals = hash.indexOf("=");
const kind = hash.slice(0, equals); // "item" or "property"
const value = decodeURIComponent(hash.slice(equals + 1)); // "2" or "123 Main Street"

let items = []; // { item, index } for every piece of equipment in the report
let title = "";
if (kind === "item" && equipmentlist[value]) {
    items = [{ item: equipmentlist[value], index: Number(value) }];
    title = equipmentlist[value].name;
    document.getElementById("report-back").href = "maintenance.html#" + value;
} else if (kind === "property") {
    equipmentlist.forEach(function(item, index) {
        if (item.property === value) {
            items.push({ item: item, index: index });
        }
    });
    // sort by unit, then name (1A, 1B, 2A ...)
    items.sort(function(a, b) {
        return ((a.item.unit || "") + a.item.name).localeCompare((b.item.unit || "") + b.item.name, undefined, { numeric: true });
    });
    title = value;
}


// ----- 2. SMALL HELPERS FOR BUILDING THE PAGE -----
// make an element with a class and some text
function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) {
        element.className = className;
    }
    if (text !== undefined) {
        element.textContent = text;
    }
    return element;
}

// an <img> that loads a stored photo (and counts as a job to wait for)
function storedImage(id, className) {
    const img = make("img", className);
    img.alt = "";
    if (String(id).startsWith("data:")) {
        img.src = id; // an old photo that hasn't been moved yet
        return img;
    }
    photoJobs.push(getPhoto(id).then(function(dataUrl) {
        if (dataUrl) {
            img.src = dataUrl;
        } else {
            img.remove();
        }
    }).catch(function() {
        img.remove();
    }));
    return img;
}

// a "label: value" line, only if there is a value
function fact(list, label, text) {
    if (!text) {
        return;
    }
    const row = make("div", "fact");
    row.appendChild(make("span", "", label));
    row.appendChild(make("b", "", text));
    list.appendChild(row);
}

// a table of services
function serviceTable(services) {
    if (!services || services.length === 0) {
        return make("p", "hint", "No services logged.");
    }
    const table = make("table", "service-table");
    const head = make("tr");
    ["Date", "Work done", "By", "Cost"].forEach(function(word) {
        head.appendChild(make("th", "", word));
    });
    table.appendChild(head);

    // newest first
    services.slice().sort(function(a, b) {
        return String(b.date).localeCompare(String(a.date));
    }).forEach(function(service) {
        const row = make("tr");
        row.appendChild(make("td", "nowrap", service.date || ""));

        const work = make("td");
        work.appendChild(make("div", "", service.notes));
        if (service.parts) {
            work.appendChild(make("small", "", "Parts: " + service.parts));
        }
        if (service.extra) {
            work.appendChild(make("small", "", service.extra));
        }
        // service photos, small
        const ids = service.photos || {};
        const kinds = ["before", "after", "receipt"].filter(function(k) { return ids[k]; });
        if (kinds.length > 0) {
            const photos = make("div", "report-photos");
            kinds.forEach(function(k) {
                const box = make("figure");
                box.appendChild(storedImage(ids[k]));
                box.appendChild(make("figcaption", "", k));
                photos.appendChild(box);
            });
            work.appendChild(photos);
        }
        row.appendChild(work);
        row.appendChild(make("td", "", service.who || ""));
        row.appendChild(make("td", "nowrap right", service.cost ? money(service.cost) : ""));
        table.appendChild(row);
    });

    // total row
    const total = make("tr", "total-row");
    total.appendChild(make("td"));
    total.appendChild(make("td", "", "Total"));
    total.appendChild(make("td"));
    total.appendChild(make("td", "nowrap right", money(totalCost(services))));
    table.appendChild(total);
    return table;
}


// ----- 3. BUILD THE REPORT -----
function buildReport() {
    if (items.length === 0) {
        reportArea.appendChild(make("p", "empty", "Nothing to report. Go back and pick some equipment."));
        return;
    }

    // the heading
    const header = make("div", "report-header");
    header.appendChild(make("div", "report-brand", "SNAP and FIX · Maintenance report"));
    header.appendChild(make("h1", "", title));
    header.appendChild(make("div", "hint", "Made on " + todayText()));
    reportArea.appendChild(header);

    // a summary for a whole property
    if (kind === "property") {
        const year = new Date().getFullYear();
        let overdue = 0;
        let spentAll = 0;
        let spentYear = 0;
        items.forEach(function(entry) {
            if (entry.item.nextService && daysUntil(entry.item.nextService) < 0) {
                overdue = overdue + 1;
            }
            spentAll = spentAll + totalCost(entry.item.services);
            spentYear = spentYear + totalCost(entry.item.services, year);
        });
        const summary = make("div", "report-summary");
        [[items.length, "items"], [overdue, "overdue"], [money(spentYear), "spent in " + year], [money(spentAll), "spent in total"]].forEach(function(pair) {
            const tile = make("div", "tile");
            tile.appendChild(make("b", "", pair[0]));
            tile.appendChild(make("span", "", pair[1]));
            summary.appendChild(tile);
        });
        reportArea.appendChild(summary);
    }

    // one section per piece of equipment
    items.forEach(function(entry) {
        const item = entry.item;
        const section = make("section", "report-item");

        const top = make("div", "report-item-top");
        if (item.photoId || item.photo) {
            top.appendChild(storedImage(item.photoId || item.photo, "report-photo"));
        }
        const facts = make("div", "facts");
        facts.appendChild(make("h2", "", item.name + (kind === "property" && item.unit ? " · " + item.unit : "")));
        fact(facts, "Model", item.modelNumber);
        fact(facts, "Location", locationText(item));
        fact(facts, "Installed", item.installDate);
        fact(facts, "Next service", item.nextService ? item.nextService + " (" + dueText(item.nextService) + ")" : "");
        fact(facts, "Warranty", item.warranty ? warrantyText(item.warranty) : "");
        fact(facts, "Spent", money(totalCost(item.services)));
        top.appendChild(facts);
        section.appendChild(top);

        section.appendChild(make("h3", "", "Service history"));
        section.appendChild(serviceTable(item.services));

        // the units this one replaced
        (item.replacedUnits || []).slice().reverse().forEach(function(old) {
            section.appendChild(make("h3", "", "Replaced unit: " + old.name + " (" + old.modelNumber + "), " + old.installDate + " to " + old.replacedOn));
            section.appendChild(serviceTable(old.services));
        });
        reportArea.appendChild(section);
    });
}
buildReport();


// ----- 4. SAVE AS PDF / PRINT -----
const pdfButton = document.getElementById("pdf-button");
pdfButton.addEventListener("click", function() {
    pdfButton.textContent = "Getting photos ready...";
    Promise.all(photoJobs).then(function() {
        pdfButton.textContent = "Save as PDF / Print";
        window.print(); // the phone's print screen, where you can pick "Save as PDF"
    });
});


// ----- 5. SHARE (WhatsApp, email, text ...) -----
// a plain-text version of the report
function reportText() {
    const lines = ["Maintenance report: " + title, "Made with Snap and Fix on " + todayText(), ""];
    items.forEach(function(entry) {
        const item = entry.item;
        lines.push(item.name + " (" + item.modelNumber + ")" + (locationText(item) ? " - " + locationText(item) : ""));
        lines.push("Installed: " + item.installDate);
        if (item.nextService) {
            lines.push("Next service: " + item.nextService + " (" + dueText(item.nextService) + ")");
        }
        if (item.warranty) {
            lines.push(warrantyText(item.warranty));
        }
        (item.services || []).slice().sort(function(a, b) {
            return String(b.date).localeCompare(String(a.date));
        }).forEach(function(service) {
            lines.push("- " + service.date + ": " + service.notes +
                (service.who ? " (" + service.who + ")" : "") +
                (service.cost ? " " + money(service.cost) : ""));
        });
        lines.push("Total spent: " + money(totalCost(item.services)));
        lines.push("");
    });
    return lines.join("\n");
}

document.getElementById("share-button").addEventListener("click", function() {
    const text = reportText();
    if (navigator.share) {
        // the phone's own share menu
        navigator.share({ title: "Maintenance report: " + title, text: text }).catch(function() {});
    } else if (navigator.clipboard) {
        // on a PC: copy it, ready to paste into an email
        navigator.clipboard.writeText(text).then(function() {
            alert("Report copied. Paste it into an email or message.");
        });
    } else {
        alert(text);
    }
});
