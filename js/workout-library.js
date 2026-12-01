const workoutLibraryKey = "shapehubWorkoutLibrary";
const legacyWorkoutKey = "shapehubSavedWorkout";
const legacyWorkoutId = "ficha-original";
const legacyWorkoutRevision = "original";

function readWorkoutData(key) {
    try {
        return JSON.parse(localStorage.getItem(key));
    } catch (error) {
        return null;
    }
}

function hasWorkoutPlan(workout) {
    return Array.isArray(workout?.plan) && workout.plan.length > 0;
}

function getWorkoutLibrary() {
    const saved = readWorkoutData(workoutLibraryKey);
    if (Array.isArray(saved?.entries)) {
        return {
            activeId: saved.activeId,
            entries: saved.entries.filter(entry => entry?.id && typeof entry.name === "string" && hasWorkoutPlan(entry.workout))
        };
    }

    const workout = readWorkoutData(legacyWorkoutKey);
    if (!hasWorkoutPlan(workout)) return { activeId: null, entries: [] };

    return {
        activeId: legacyWorkoutId,
        entries: [{ id: legacyWorkoutId, revision: legacyWorkoutRevision, name: "Treino salvo", workout }]
    };
}

function getSelectedWorkoutEntry(library = getWorkoutLibrary()) {
    const requested = new URLSearchParams(window.location.search).get("ficha");
    return library.entries.find(entry => entry.id === requested)
        || library.entries.find(entry => entry.id === library.activeId)
        || library.entries[0]
        || null;
}

function getWorkoutPlanSignature(workout) {
    return JSON.stringify([workout.level, workout.place, workout.plan.map(day => day.exercises)]);
}

function getLegacyWorkoutDays(entry) {
    if (entry.id !== legacyWorkoutId || entry.revision !== legacyWorkoutRevision) return {};

    const legacy = readWorkoutData(legacyWorkoutKey);
    const progress = readWorkoutData("shapehubWorkoutSessions");
    if (!hasWorkoutPlan(legacy) || progress?.workoutKey !== JSON.stringify(legacy)) return {};

    return getWorkoutPlanSignature(legacy) === getWorkoutPlanSignature(entry.workout) ? progress.days ?? {} : {};
}

function createWorkoutId() {
    return Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16).padStart(8, "0")).join("");
}

function saveWorkoutEntry(name, workout, targetId) {
    const library = getWorkoutLibrary();
    const existing = library.entries.find(entry => entry.id === targetId);
    if (targetId && !existing) return { error: "Essa ficha não está mais disponível. Selecione outra opção." };

    const normalizedName = name.normalize("NFC").toLocaleLowerCase("pt-BR");
    const duplicate = library.entries.some(entry => entry.id !== targetId && entry.name.normalize("NFC").toLocaleLowerCase("pt-BR") === normalizedName);
    if (duplicate) return { error: "Já existe uma ficha com esse nome. Escolha outro nome ou selecione a ficha para atualizar." };

    const samePlan = existing && getWorkoutPlanSignature(existing.workout) === getWorkoutPlanSignature(workout);
    const entry = {
        id: existing?.id ?? createWorkoutId(),
        revision: samePlan ? existing.revision : createWorkoutId(),
        name,
        workout
    };

    library.entries = existing ? library.entries.map(item => item.id === entry.id ? entry : item) : [...library.entries, entry];
    library.activeId = entry.id;
    localStorage.setItem(workoutLibraryKey, JSON.stringify(library));
    return { entry };
}

function rememberSelectedWorkout(id) {
    const library = getWorkoutLibrary();
    if (library.activeId !== id && library.entries.some(entry => entry.id === id)) {
        localStorage.setItem(workoutLibraryKey, JSON.stringify({ ...library, activeId: id }));
    }
}
