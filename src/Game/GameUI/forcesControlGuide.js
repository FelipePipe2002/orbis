/*! Orbis — what the controls in Forces do, AGPL-3.0-or-later (see LICENSE). */
export const forcesControlGuide = {
    "forces-type": {
        label: "Unit type",
        text: "Choose the kind of formation you want to deploy. The scenario sets which types are available.",
        order: 10,
    },
    "forces-strength": {
        label: "Strength",
        text: "Enter a percentage from 1 to 100. A formation at 50% has half its full strength.",
        challenge: "A formation is down to half its usual numbers. Where would you enter 50?",
        order: 20,
    },
    "forces-name": {
        label: "Unit name",
        text: "Give this formation a name you’ll recognise in reports. Leave it blank for a name based on its type and number.",
        example: "North Bank Volunteers",
    },
    "forces-composition": {
        label: "Composition",
        text: "Describe what the formation contains. This detail goes with the deployment request.",
        example: "Two rescue boats and a team of engineers",
    },
    "forces-place": {
        label: "Place on map",
        text: "Click a location to queue the deployment, or choose Cancel on the map. The next round can confirm, relocate or reject the unit.",
        challenge: "The new formation is ready. Which button lets you choose where it should appear?",
        order: 30,
    },
    "forces-cancel-place": {
        label: "Cancel placement",
        text: "Leave placement mode before choosing a point. Your next click on the map won’t place or move anything.",
    },
    "forces-locate": {
        label: "Locate a unit",
        text: "Select a row to centre the map on that formation. The unit stays where it is.",
        order: 40,
    },
    "forces-edit": {
        label: "Edit this unit",
        text: "Open the correction form, even for another country’s unit. Saving edits or moving a unit here changes the game directly.",
    },
    "forces-edit-name": {
        label: "Rename the unit",
        text: "Correct the name of this formation. If you clear the field, Save keeps its current name.",
    },
    "forces-edit-type": {
        label: "Change unit type",
        text: "Correct the kind of unit shown in the record. The same formation keeps its identity and owner.",
    },
    "forces-edit-strength": {
        label: "Correct strength",
        text: "Set the existing formation’s strength from 1% to 100%. Save applies this figure immediately.",
    },
    "forces-edit-status": {
        label: "Unit status",
        text: "Correct the unit’s recorded state. Setting it to Moving won’t give it a destination.",
    },
    "forces-note": {
        label: "Note",
        text: "Add context to the unit’s record. Clear the field and save to remove the note.",
    },
    "forces-save": {
        label: "Save",
        text: "Write your corrections directly to the unit. This takes effect immediately without a queued order or AI review.",
    },
    "forces-move": {
        label: "Move on map",
        text: "Click a point to relocate the unit immediately without a movement order. Save any other edits first or they will be lost.",
    },
    "forces-cancel-edit": {
        label: "Cancel edits",
        text: "Close the form and discard unsaved corrections. Earlier saved changes stay in place.",
    },
};
