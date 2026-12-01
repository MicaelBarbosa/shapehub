function setupWorkoutSession() {
    const entry = selectedWorkoutEntry;
    if (!entry) return;

    const workout = entry.workout;
    const storageKey = `shapehubWorkoutSessions:${entry.id}:${entry.revision}`;
    const equipmentKey = "shapehubEquipmentSettings";
    const workoutKey = getWorkoutPlanSignature(workout);
    const plan = workout.plan.map(function(day) {
        return {
            title: day.title,
            exercises: day.exercises.map(exercise => getExercisePrescription(exercise, workout.level))
        };
    });
    const overview = document.getElementById("savedWorkoutView");
    const libraryPicker = document.getElementById("workoutLibraryPicker");
    const panel = document.getElementById("workoutSession");
    const title = document.getElementById("workoutSessionTitle");
    const progress = document.getElementById("workoutSessionProgress");
    const progressLabel = document.getElementById("workoutSessionProgressLabel");
    const warmupPanel = document.getElementById("workoutWarmup");
    const warmupBadge = document.getElementById("workoutWarmupBadge");
    const warmupFirstExercise = document.getElementById("workoutWarmupFirstExercise");
    const warmupSteps = document.getElementById("workoutWarmupSteps");
    const warmupSource = document.getElementById("workoutWarmupSource");
    const warmupClock = document.getElementById("workoutWarmupClock");
    const warmupStatus = document.getElementById("workoutWarmupStatus");
    const warmupToggle = document.getElementById("workoutWarmupToggle");
    const warmupDone = document.getElementById("workoutWarmupDone");
    const warmupContinue = document.getElementById("workoutWarmupContinue");
    const exercises = document.getElementById("workoutSessionExercises");
    const recordTemplate = document.getElementById("workoutSetRecordTemplate");
    const equipmentTemplate = document.getElementById("workoutEquipmentTemplate");
    const restart = document.getElementById("workoutRestart");
    const restClock = document.getElementById("workoutRestClock");
    const restStatus = document.getElementById("workoutRestStatus");
    const restToggle = document.getElementById("workoutRestToggle");
    const restSkip = document.getElementById("workoutRestSkip");
    const restDuration = document.getElementById("workoutRestDuration");
    const dayLinks = Array.from(overview.querySelectorAll("[data-workout-day]"));
    const dayTotals = plan.map(day => day.exercises.reduce((total, exercise) => total + exercise.count, 0));
    const formatNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 });
    const warmupGuides = {
        strength: {
            steps: [
                "Aqueça com uma caminhada ou outra atividade aeróbica leve por 5 a 10 minutos.",
                "No primeiro exercício, use uma carga que permita controlar o movimento. Peça ajuda para conferir o ajuste e a execução se tiver dúvidas."
            ],
            source: "Mayo Clinic",
            url: "https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842"
        },
        cardio: {
            steps: [
                "Comece a mesma atividade em ritmo leve por 5 a 10 minutos.",
                "Aumente o ritmo aos poucos antes de passar à parte mais intensa do treino."
            ],
            source: "American Heart Association",
            url: "https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/warm-up-cool-down"
        },
        mobility: {
            steps: [
                "Comece com alguns minutos de movimento leve, como caminhar.",
                "Faça os primeiros movimentos devagar e dentro de uma amplitude confortável."
            ],
            source: "American Heart Association",
            url: "https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/flexibility-exercise-stretching"
        }
    };
    let activeDay = null;
    let session;
    let checks = [];
    let timerId;
    const objectData = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};

    function readSessions() {
        const saved = readWorkoutData(storageKey);
        if (!saved) return objectData(getLegacyWorkoutDays(entry));
        return saved.workoutKey === workoutKey ? objectData(saved.days) : {};
    }

    function newWarmup() {
        return { duration: 300, endsAt: 0, pausedSeconds: null, done: false };
    }

    function readSession(day, days = readSessions()) {
        const saved = objectData(days[day]);
        const completed = new Set(Array.isArray(saved.completed) ? saved.completed : []);
        const validChecks = plan[day - 1].exercises.flatMap((exercise, index) =>
            Array.from({ length: exercise.count }, (_, series) => index + "-" + series));
        return {
            duration: 60,
            endsAt: 0,
            pausedSeconds: null,
            ...saved,
            completed: validChecks.filter(check => completed.has(check)),
            records: objectData(saved.records),
            previousRecords: objectData(saved.previousRecords),
            warmup: { ...newWarmup(), ...objectData(saved.warmup) }
        };
    }

    function saveSession() {
        const days = readSessions();
        days[activeDay] = session;
        saveLocalData(storageKey, { workoutKey, days });
    }

    function updateDayLinks() {
        const days = readSessions();

        dayLinks.forEach(function(link, index) {
            const completed = readSession(index + 1, days).completed.length;
            let label = "Iniciar treino";

            if (completed === dayTotals[index]) {
                label = "Ver treino concluído";
            } else if (completed > 0) {
                label = "Continuar treino";
            }

            link.textContent = label;
            link.setAttribute("aria-label", `${label} do dia ${index + 1}`);
        });
    }

    function updateProgress() {
        let completed = 0;
        for (const check of checks) {
            check.checked = session.completed.includes(check.value);
            completed += Number(check.checked);
        }

        const finished = completed === checks.length;
        progress.value = completed;
        progressLabel.textContent = finished ? "Treino concluído!" : `${completed} de ${checks.length} etapas concluídas`;
        restart.hidden = !finished;
        return finished;
    }

    function remainingSeconds(countdown) {
        if (countdown.endsAt) {
            return Math.max(0, Math.ceil((countdown.endsAt - Date.now()) / 1000));
        }

        return countdown.pausedSeconds ?? countdown.duration;
    }

    function formatCountdown(remaining) {
        const minutes = String(Math.floor(remaining / 60)).padStart(2, "0");
        const seconds = String(remaining % 60).padStart(2, "0");
        return `${minutes}:${seconds}`;
    }

    function startCountdown(countdown, seconds) {
        countdown.endsAt = Date.now() + seconds * 1000;
        countdown.pausedSeconds = null;
    }

    function toggleCountdown(countdown) {
        const remaining = remainingSeconds(countdown);
        if (countdown.endsAt && remaining > 0) {
            countdown.endsAt = 0;
            countdown.pausedSeconds = remaining;
        } else {
            startCountdown(countdown, countdown.pausedSeconds ?? countdown.duration);
        }
    }

    function updateRest() {
        const remaining = remainingSeconds(session);
        const running = Boolean(session.endsAt && remaining);
        const paused = session.pausedSeconds !== null;
        const clock = formatCountdown(remaining);
        const status = running ? "Em andamento" : paused ? "Pausado" : session.endsAt ? "Descanso concluído" : "Pronto";
        const action = running ? "Pausar" : paused ? "Retomar" : "Iniciar";

        if (restClock.textContent !== clock) restClock.textContent = clock;
        if (restStatus.textContent !== status) restStatus.textContent = status;
        if (restToggle.textContent !== action) restToggle.textContent = action;
        restSkip.disabled = !running && !paused;
        return running;
    }

    function updateWarmup() {
        const warmup = session.warmup;
        const remaining = warmup.done ? 0 : remainingSeconds(warmup);
        const running = Boolean(warmup.endsAt && remaining);
        const paused = warmup.pausedSeconds !== null;
        const clock = formatCountdown(remaining);
        const action = running ? "Pausar aquecimento" : paused ? "Retomar aquecimento" : "Iniciar aquecimento";
        const status = warmup.done ? "Concluído" : running ? "Em andamento" : paused ? "Pausado" : warmup.endsAt ? "Tempo concluído" : "Cronômetro opcional";

        if (warmupClock.textContent !== clock) warmupClock.textContent = clock;
        if (warmupStatus.textContent !== status) warmupStatus.textContent = status;
        if (warmupToggle.textContent !== action) warmupToggle.textContent = action;
        warmupBadge.hidden = !warmup.done;
        warmupToggle.disabled = warmup.done;
        warmupDone.checked = warmup.done;
        return running;
    }

    function updateTimers() {
        const restRunning = updateRest();
        const warmupRunning = updateWarmup();
        const running = restRunning || warmupRunning;

        if (running && !timerId) {
            timerId = window.setInterval(updateTimers, 250);
        } else if (!running && timerId) {
            window.clearInterval(timerId);
            timerId = undefined;
        }
    }

    function renderWarmup(firstExercise) {
        warmupPanel.hidden = !firstExercise;
        if (!firstExercise) return;

        const guide = warmupGuides[firstExercise.type];

        warmupFirstExercise.textContent = `Primeiro exercício: ${firstExercise.name}`;
        warmupSteps.replaceChildren(...guide.steps.map(function(step) {
            const item = document.createElement("li");
            item.textContent = step;
            return item;
        }));
        warmupSource.href = guide.url;
        warmupSource.textContent = guide.source;
        warmupPanel.open = session.warmup.endsAt > Date.now() || session.warmup.pausedSeconds !== null;
    }

    function readEquipmentSettings() {
        return objectData(readLocalData(equipmentKey));
    }

    function updateEquipmentField(field, setting) {
        if (field !== document.activeElement) field.value = setting;

        const preview = field.closest("details").querySelector("[data-equipment-preview]");
        preview.hidden = !setting;
        preview.textContent = setting;
    }

    function renderRecordLog(prescription, exerciseIndex) {
        const hasSets = prescription.type === "strength";
        const exerciseKey = normalizeExerciseText(prescription.name);
        const cardioEquipment = prescription.type === "cardio" && exerciseKey.match(/^(esteira|bike|eliptico)\b/)?.[1];
        const hasGymEquipment = workout.place === "Academia" && (!Array.isArray(workout.equipment) || workout.equipment.includes("academia"));
        const hasEquipment = hasGymEquipment && (hasSets || cardioEquipment);
        if (!hasSets && !hasEquipment) return null;

        const log = document.createElement("details");
        const summary = document.createElement("summary");
        log.className = "workout-record-log";
        summary.textContent = hasSets ? "Registrar séries" : "Regulagem do aparelho";
        log.append(summary);

        if (hasSets) {
            const preview = document.createElement("span");
            const entries = document.createElement("div");
            preview.className = "workout-record-preview";
            preview.dataset.recordPreview = "";
            preview.hidden = true;
            summary.append(preview);
            entries.className = "workout-set-records";

            for (let index = 0; index < prescription.count; index += 1) {
                const entry = recordTemplate.content.firstElementChild.cloneNode(true);
                entry.dataset.setRecord = `${exerciseIndex}-${index}`;
                entry.querySelector("legend").textContent = `Série ${index + 1}`;
                entries.append(entry);
            }

            log.append(entries);
        }

        if (hasEquipment) {
            const preview = document.createElement("span");
            const label = equipmentTemplate.content.firstElementChild.cloneNode(true);
            const field = label.querySelector("input");
            const key = cardioEquipment || exerciseKey;
            preview.className = "workout-record-preview";
            preview.dataset.equipmentPreview = "";
            summary.append(preview);
            summary.after(label);
            field.dataset.equipmentSetting = key;
            if (cardioEquipment === "bike") field.placeholder = "Ex.: selim na posição 4";
            updateEquipmentField(field, readEquipmentSettings()[key] ?? "");
        }
        return log;
    }

    function describeRecord(record) {
        const parts = [];

        if (record?.load !== undefined) parts.push(`${formatNumber.format(record.load)} kg`);
        if (record?.reps !== undefined) parts.push(`${record.reps} ${record.reps === 1 ? "repetição" : "repetições"}`);
        if (record?.effort) parts.push(`esforço ${record.effort}`);

        return parts.join(" · ");
    }

    function updateRecordError(entry, fields) {
        entry.querySelector("[data-set-error]").hidden = Array.from(fields).every(field => field.validity.valid);
    }

    function updateRecordLogs() {
        for (const preview of exercises.querySelectorAll("[data-record-preview]")) {
            const log = preview.closest("details");
            let previewText = "";

            for (const entry of log.querySelectorAll("[data-set-record]")) {
                const id = entry.dataset.setRecord;
                const record = session.records[id];
                const previous = entry.querySelector("[data-set-previous]");
                const description = describeRecord(session.previousRecords[id]);
                const fields = entry.querySelectorAll("[data-set-field]");

                for (const field of fields) {
                    if (field !== document.activeElement) {
                        field.value = record?.[field.dataset.setField] ?? "";
                    }
                }

                updateRecordError(entry, fields);
                previous.hidden = !description;
                previous.textContent = description ? `Anterior: ${description}` : "";

                if (description && !previewText) {
                    previewText = `Anterior (${entry.querySelector("legend").textContent}): ${description}`;
                }
            }

            preview.hidden = !previewText;
            preview.textContent = previewText;
        }
    }

    function renderExercise(prescription, exerciseIndex) {
        const card = document.createElement("div");
        const group = document.createElement("fieldset");
        const legend = document.createElement("legend");
        const details = document.createElement("p");
        const sets = document.createElement("div");
        const unit = prescription.type === "mobility" ? "Rodada" : "Série";

        card.className = "workout-exercise";
        legend.textContent = prescription.name;
        details.textContent = formatPrescription(prescription, prescription.count);
        sets.className = "workout-set-list";

        for (let index = 0; index < prescription.count; index += 1) {
            const label = document.createElement("label");
            const check = document.createElement("input");
            label.className = "workout-set";
            check.type = "checkbox";
            check.value = `${exerciseIndex}-${index}`;
            label.append(check, prescription.type === "cardio" ? "Concluir atividade" : `${unit} ${index + 1}`);
            sets.append(label);
            checks.push(check);
        }

        group.append(legend, details, sets);
        const log = renderRecordLog(prescription, exerciseIndex);
        if (log) group.append(log);
        card.append(group);
        return card;
    }

    function showCurrentDay(moveFocus = true) {
        const match = window.location.hash.match(/^#dia-(\d+)$/);
        const dayNumber = Number(match?.[1]);
        const day = plan[dayNumber - 1];
        const previousDay = activeDay;

        if (!day) {
            panel.hidden = true;
            overview.hidden = false;
            libraryPicker.hidden = false;
            activeDay = null;
            window.clearInterval(timerId);
            timerId = undefined;
            updateDayLinks();
            if (moveFocus && previousDay !== null) dayLinks[previousDay - 1]?.focus();
            return;
        }

        activeDay = dayNumber;
        session = readSession(dayNumber);
        checks = [];
        title.textContent = `Dia ${dayNumber} · ${day.title}`;
        exercises.replaceChildren(...day.exercises.map(renderExercise));
        progress.max = checks.length;
        renderWarmup(day.exercises[0]);
        restDuration.value = session.duration;
        overview.hidden = true;
        libraryPicker.hidden = true;
        panel.hidden = false;
        updateRecordLogs();
        updateProgress();
        updateTimers();
        if (moveFocus) title.focus();
    }

    exercises.addEventListener("input", function(event) {
        const field = event.target;
        const equipment = field.dataset.equipmentSetting;

        if (equipment) {
            const settings = readEquipmentSettings();
            const setting = field.value.trim();
            if (setting) {
                settings[equipment] = setting;
            } else {
                delete settings[equipment];
            }
            saveLocalData(equipmentKey, settings);
            updateEquipmentField(field, setting);
            return;
        }

        const key = field.dataset.setField;
        if (!key) return;

        const entry = field.closest("[data-set-record]");
        updateRecordError(entry, entry.querySelectorAll("[data-set-field]"));
        if (!field.validity.valid) return;

        const id = entry.dataset.setRecord;
        session = readSession(activeDay);
        const record = { ...session.records[id] };

        if (field.value === "") {
            delete record[key];
        } else {
            record[key] = field.type === "number" ? field.valueAsNumber : field.value;
        }

        if (Object.keys(record).length) {
            session.records[id] = record;
        } else {
            delete session.records[id];
        }
        saveSession();
    });

    exercises.addEventListener("change", function(event) {
        const check = event.target;
        if (!checks.includes(check)) return;

        session = readSession(activeDay);
        if (check.checked && !session.completed.includes(check.value)) {
            session.completed.push(check.value);
        } else if (!check.checked) {
            session.completed = session.completed.filter(value => value !== check.value);
        }

        if (updateProgress()) {
            session.endsAt = 0;
            session.pausedSeconds = null;
        } else if (check.checked) {
            startCountdown(session, session.duration);
        }

        saveSession();
        updateTimers();
    });

    warmupToggle.addEventListener("click", function() {
        session = readSession(activeDay);
        toggleCountdown(session.warmup);
        saveSession();
        updateTimers();
    });

    warmupDone.addEventListener("change", function() {
        session = readSession(activeDay);
        session.warmup = { ...newWarmup(), done: warmupDone.checked };
        saveSession();
        updateTimers();
    });

    warmupContinue.addEventListener("click", function() {
        warmupPanel.open = false;
        checks[0]?.focus();
    });

    restToggle.addEventListener("click", function() {
        session = readSession(activeDay);
        toggleCountdown(session);
        saveSession();
        updateTimers();
    });

    restSkip.addEventListener("click", function() {
        session = readSession(activeDay);
        session.endsAt = 0;
        session.pausedSeconds = null;
        saveSession();
        updateTimers();
    });

    restDuration.addEventListener("change", function() {
        session = readSession(activeDay);
        session.duration = Number(restDuration.value);
        saveSession();
        updateTimers();
    });

    restart.addEventListener("click", function() {
        session = readSession(activeDay);
        if (!checks.every(check => session.completed.includes(check.value))) return;

        session.previousRecords = { ...session.previousRecords, ...session.records };
        session.records = {};
        session.completed = [];
        session.endsAt = 0;
        session.pausedSeconds = null;
        session.warmup = newWarmup();
        saveSession();
        updateRecordLogs();
        updateProgress();
        updateTimers();
        checks[0]?.focus();
    });

    window.addEventListener("hashchange", () => showCurrentDay());
    window.addEventListener("storage", function(event) {
        if (event.key === userStorageKey(equipmentKey) && activeDay !== null) {
            const settings = readEquipmentSettings();
            for (const field of exercises.querySelectorAll("[data-equipment-setting]")) {
                updateEquipmentField(field, settings[field.dataset.equipmentSetting] ?? "");
            }
            return;
        }
        if (event.key !== userStorageKey(storageKey)) return;

        if (activeDay === null) {
            updateDayLinks();
        } else {
            session = readSession(activeDay);
            restDuration.value = session.duration;
            updateRecordLogs();
            updateProgress();
            updateTimers();
        }
    });
    showCurrentDay(false);
}

setupWorkoutSession();
