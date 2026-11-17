import type { Exercise, ExerciseCategory, ExerciseGuidance, MovementPattern, MuscleGroup } from "./types";

type Movement = [name: string, category: ExerciseCategory, pattern: MovementPattern, muscles: MuscleGroup[], equipment: string, cue: string];

const movements: Movement[] = [
  ["Goblet squat", "squat/quad dominant", "squat", ["quads", "glutes"], "dumbbell, kettlebell", "Hold the bell at your chest; sit between your hips while keeping the whole foot planted."],
  ["Box squat", "squat/quad dominant", "squat", ["quads", "glutes"], "barbell, rack, box", "Set a box at a controllable depth; touch down gently without rocking before standing."],
  ["Belt squat", "squat/quad dominant", "squat", ["quads", "glutes"], "belt squat machine", "Secure the belt over your hips; descend between the handles without hanging from them."],
  ["Bodyweight squat", "squat/quad dominant", "squat", ["quads", "glutes"], "bodyweight", "Reach forward for balance; lower only as far as your heels can stay down."],
  ["Step-up", "squat/quad dominant", "singleLeg", ["quads", "glutes"], "box, dumbbells", "Place the full lead foot on a low box; drive through it without springing off the trailing leg."],
  ["Reverse lunge", "squat/quad dominant", "singleLeg", ["quads", "glutes"], "dumbbells", "Step back into a stable split stance; lower vertically and push through the front foot."],
  ["Lateral lunge", "squat/quad dominant", "singleLeg", ["quads", "glutes"], "bodyweight", "Step sideways and sit into that hip while keeping the opposite leg long."],
  ["Bulgarian split squat", "squat/quad dominant", "singleLeg", ["quads", "glutes"], "bench, dumbbells", "Rest the rear foot on a low bench; bend the front knee with your hips facing forward."],
  ["Single-leg Romanian deadlift", "hinge/posterior chain", "singleLeg", ["hamstrings", "glutes"], "dumbbells", "Keep a soft standing knee; send the free leg back as your torso tips forward without rotating."],
  ["Cable pull-through", "hinge/posterior chain", "hinge", ["glutes", "hamstrings"], "cable", "Face away from a low rope pulley; hinge back then stand by extending your hips."],
  ["Glute bridge", "hinge/posterior chain", "hinge", ["glutes"], "mat", "Lie with knees bent and feet flat; lift your hips without arching your lower back."],
  ["Back extension", "hinge/posterior chain", "hinge", ["glutes", "hamstrings", "lowerBack"], "back extension bench", "Set the pad below your hip crease; hinge over it and finish with your body in a straight line."],
  ["Seated leg curl", "hinge/posterior chain", "hinge", ["hamstrings"], "machine", "Align your knee with the machine pivot; curl without lifting your hips from the seat."],
  ["Standing leg curl", "hinge/posterior chain", "singleLeg", ["hamstrings"], "machine", "Keep the working thigh still; bend the knee without tipping your pelvis forward."],
  ["Dumbbell bench press", "horizontal press", "horizontalPush", ["chest", "triceps"], "dumbbells, bench", "Plant your feet and lower the bells beside your chest; keep wrists stacked over elbows."],
  ["Machine chest press", "horizontal press", "horizontalPush", ["chest", "triceps"], "machine", "Adjust the seat so handles meet mid-chest; press without lifting your shoulders forward."],
  ["Push-up", "horizontal press", "horizontalPush", ["chest", "triceps"], "bodyweight", "Place hands slightly wider than shoulders; lower your chest while keeping hips and ribs connected."],
  ["Incline push-up", "horizontal press", "horizontalPush", ["chest", "triceps"], "bench", "Put hands on a sturdy elevated surface; keep a straight body as you lower toward it."],
  ["Dumbbell floor press", "horizontal press", "horizontalPush", ["chest", "triceps"], "dumbbells, mat", "Lie with bent knees; lower until upper arms touch the floor gently, then press."],
  ["Seated dumbbell press", "vertical press", "verticalPush", ["frontDelts", "triceps"], "dumbbells, bench", "Use back support; press from shoulder height without leaning back to finish."],
  ["Landmine press", "vertical press", "verticalPush", ["frontDelts", "triceps"], "barbell, landmine", "Hold the sleeve near your shoulder; press forward and upward while keeping ribs down."],
  ["Machine shoulder press", "vertical press", "verticalPush", ["frontDelts", "triceps"], "machine", "Set handles around shoulder height; press in a comfortable arc without shrugging."],
  ["Single-arm dumbbell row", "horizontal pull", "horizontalPull", ["lats", "upperBackTraps"], "dumbbell, bench", "Support one hand on the bench; pull the bell toward your hip without twisting your torso."],
  ["Inverted row", "horizontal pull", "horizontalPull", ["upperBackTraps", "lats"], "rack", "Secure a fixed bar; keep your body straight and draw your chest toward the bar."],
  ["Seated machine row", "horizontal pull", "horizontalPull", ["upperBackTraps", "lats"], "machine", "Keep your chest against the pad; pull handles back without driving your head forward."],
  ["Neutral-grip pulldown", "vertical pull", "verticalPull", ["lats", "biceps"], "cable", "Secure your thighs; draw the neutral handles toward your upper chest without swinging."],
  ["Assisted pull-up", "vertical pull", "verticalPull", ["lats", "biceps"], "assisted pull-up machine", "Choose enough assistance for control; pull elbows toward your ribs without bouncing the pad."],
  ["Dumbbell pullover", "vertical pull", "verticalPull", ["lats", "chest"], "dumbbell, bench", "Support your head on the bench; lower the bell overhead only while your ribs stay down."],
  ["Preacher curl", "arms", "armIsolation", ["biceps"], "preacher bench, dumbbell", "Place upper arms against the pad; curl without lifting your shoulders or snapping the elbow straight."],
  ["Incline dumbbell curl", "arms", "armIsolation", ["biceps"], "bench, dumbbells", "Let arms hang from an inclined bench; curl while keeping upper arms still."],
  ["Cable curl", "arms", "armIsolation", ["biceps"], "cable", "Stand back from a low pulley; bend your elbows without using hip momentum."],
  ["Lying triceps extension", "arms", "armIsolation", ["triceps"], "bench, dumbbells", "Hold upper arms above your chest; bend elbows toward either side of your head, then extend."],
  ["Close-grip bench press", "horizontal press", "horizontalPush", ["triceps", "chest"], "barbell, bench, rack", "Use a comfortable shoulder-width grip; keep forearms vertical rather than forcing hands together."],
  ["Cable lateral raise", "shoulders", "shoulderIsolation", ["sideDelts"], "cable", "Start with the handle by your side; lead with the elbow to shoulder height without leaning."],
  ["Reverse pec deck", "shoulders", "shoulderIsolation", ["rearDelts", "upperBackTraps"], "machine", "Face the pad with soft elbows; open the arms without arching your back."],
  ["Seated calf raise", "calves", "calf", ["calves"], "machine", "Place pads above the knees; lower heels slowly and rise through the balls of your feet."],
  ["Single-leg calf raise", "calves", "calf", ["calves"], "step", "Use light hand support; raise one heel without rolling your ankle outward."],
  ["Dead bug", "core", "core", ["abs"], "mat", "Lie with hips and knees bent; extend opposite arm and leg without lifting your lower ribs."],
  ["Bird dog", "core", "core", ["abs", "lowerBack"], "mat", "From hands and knees, reach opposite arm and leg long without rotating your pelvis."],
  ["Side plank", "core", "core", ["obliques"], "mat", "Stack your elbow below your shoulder; lift your hips and keep your body aligned."],
  ["Front plank", "core", "core", ["abs"], "mat", "Place elbows under shoulders; brace while breathing and keep your hips level."],
  ["Ab wheel rollout", "core", "core", ["abs", "lats"], "ab wheel, mat", "Start kneeling; roll only as far as you can maintain your rib and pelvic position."],
  ["Hanging knee raise", "core", "core", ["abs"], "pull-up bar", "Hang from a secure bar; curl the pelvis upward as you bring knees toward your chest."],
  ["Suitcase carry", "grip/forearms", "carry", ["forearmsGrip", "obliques"], "dumbbell", "Hold one weight at your side; walk slowly without leaning toward or away from it."],
  ["Plate pinch hold", "grip/forearms", "carry", ["forearmsGrip"], "weight plates", "Pinch smooth plate faces with fingers and thumb; keep plates away from your feet."],
  ["Wrist curl", "grip/forearms", "armIsolation", ["forearmsGrip"], "dumbbell, bench", "Support your forearms with palms up; move through the wrist without lifting your elbows."],
  ["Scapular pull-up", "rotator cuff / scapular control", "prehab", ["rotatorCuffScapula", "lats"], "pull-up bar", "Hang with straight elbows; gently draw shoulder blades down, then return without swinging."],
  ["Prone T-raise", "rotator cuff / scapular control", "prehab", ["rearDelts", "rotatorCuffScapula"], "bench", "Lie chest-down; lift arms out to a T with thumbs upward and a relaxed neck."],
  ["Ankle rocks", "mobility", "recovery", ["calves"], "mat", "In half-kneeling, move the front knee over the toes while keeping the heel grounded."],
  ["90/90 hip switches", "mobility", "recovery", ["glutes"], "mat", "Sit with both knees bent; rotate them side to side within a comfortable hip range."],
  ["Thoracic open book", "mobility", "recovery", ["upperBackTraps"], "mat", "Lie on your side with knees stacked; rotate the upper arm and chest open without lifting your knees."],
  ["Cat-cow", "mobility", "recovery", ["lowerBack"], "mat", "From hands and knees, slowly round and extend your spine through a small comfortable range."],
  ["Half-kneeling hip flexor stretch", "mobility", "recovery", ["quads", "glutes"], "mat", "Kneel with one foot forward; gently tuck your pelvis before shifting forward slightly."],
  ["Adductor rock-back", "mobility", "recovery", ["glutes"], "mat", "From hands and knees, extend one leg sideways; ease your hips backward without forcing the inner thigh."],
  ["Shoulder controlled circles", "mobility", "recovery", ["rotatorCuffScapula"], "bodyweight", "Move one straight arm slowly around the shoulder; reduce the circle before the ribs start moving."],
  ["Quadruped thoracic rotation", "mobility", "recovery", ["upperBackTraps"], "mat", "Place one hand behind your head on all fours; turn that elbow upward while keeping hips level."],
  ["Seated hamstring stretch", "mobility", "recovery", ["hamstrings"], "bench", "Extend one leg with a soft knee; hinge from the hips until you feel a gentle back-of-thigh stretch."],
  ["Doorway chest stretch", "mobility", "recovery", ["chest"], "doorway", "Rest a forearm on the frame below shoulder height; turn away slightly without pulling the shoulder forward."],
  ["Wrist rocks", "mobility", "recovery", ["forearmsGrip"], "mat", "Place palms on the mat; shift weight gently forward and back without lifting the base of your fingers."],
  ["Standing hip circles", "mobility", "recovery", ["glutes"], "bodyweight", "Hold a support; lift one knee and trace a small hip circle without rotating your trunk."],
  ["Heel-to-toe balance walk", "mobility", "recovery", ["calves"], "bodyweight", "Walk along a clear line with each heel near the opposite toes; keep a wall within reach."],
  ["Box jump", "squat/quad dominant", "squat", ["quads", "glutes"], "box", "Use a low stable box; jump with arm drive, land quietly, and step down between repetitions."],
  ["Medicine ball chest pass", "horizontal press", "horizontalPush", ["chest", "triceps"], "medicine ball, wall", "Use a rebound-rated ball and safe wall; push from your chest and reset before each throw."],
  ["Kettlebell swing", "hinge/posterior chain", "hinge", ["glutes", "hamstrings"], "kettlebell", "Hike the bell back between your legs; drive your hips to float it rather than lifting with your arms."],
  ["Sled push", "squat/quad dominant", "singleLeg", ["quads", "glutes"], "sled", "Grip stable handles; brace and take short deliberate steps on a clear lane."],
  ["Stationary bike", "cardio", "cardio", [], "bike", "Adjust the saddle for a slight knee bend at the bottom; pedal smoothly without rocking your hips."],
  ["Rowing", "cardio", "cardio", [], "rowing machine", "Drive legs, then open the hips, then draw the handle; recover arms, hips, then knees."],
  ["Stair climber", "cardio", "cardio", [], "stair climber", "Start slowly; place the whole foot on each step and use rails for balance rather than body support."],
  ["SkiErg", "cardio", "cardio", [], "ski erg", "Start tall with soft knees; bring the handles down with your trunk and arms before returning smoothly."],
  ["Outdoor cycling", "cardio", "cardio", [], "bicycle, helmet", "Check brakes and fit before riding; keep cadence comfortable and watch the route rather than the display."]
];

const setupByPattern: Record<MovementPattern, string> = {
  squat: "Choose a stable stance and set supports before adding load.", hinge: "Stand balanced over your feet and brace before moving through the hips.", horizontalPush: "Set your support and grip so the wrist stays aligned with the forearm.", verticalPush: "Use a stable stance or seat, with ribs over the pelvis.", horizontalPull: "Set the handle or support so you can reach without rounding your lower back.", verticalPull: "Secure the grip and leg support before starting the pull.", singleLeg: "Set a comfortable split stance and keep a stable support nearby.", armIsolation: "Keep the upper arm supported or still, with wrists comfortably aligned.", shoulderIsolation: "Use a light load and a relaxed neck, leaving room for the arms to move.", core: "Position your ribs over your pelvis and start with a controllable range.", carry: "Clear the route, grip securely, and stand tall before starting.", calf: "Place the ball of the foot securely and use a hand support for balance.", prehab: "Use a light resistance and set the shoulder in a comfortable position.", cardio: "Adjust the machine to your body and begin at an easy pace.", recovery: "Use a stable support and choose a small, comfortable starting range."
};

const namedCues: Record<string, string> = {
  "front-squat": "Rest the bar across the front of your shoulders; keep elbows high as you sit between your hips.",
  "hack-squat": "Place shoulders under the pads and feet firmly on the platform; lower without letting the pelvis peel away.",
  "trap-bar-deadlift": "Stand centered inside the handles; brace, push the floor away, and finish tall without leaning back.",
  "conventional-deadlift": "Set the bar over mid-foot, take out slack with straight arms, then stand with the bar close to your legs.",
  "romanian-deadlift": "Start upright with soft knees; send hips back while sliding the bar down your thighs, stopping before the back rounds.",
  "bench-press": "Place eyes below the racked bar and feet firmly down; lower to mid-chest with wrists over elbows and press back up.",
  "incline-dumbbell-press": "Use a modest bench incline; lower the bells beside your upper chest without letting your shoulders roll forward.",
  "overhead-press": "Begin with the bar near the upper chest; brace, move your head slightly back, and press overhead without leaning.",
  "barbell-row": "Hinge into a stable torso angle; draw the bar toward your lower ribs while keeping the hips quiet.",
  "chest-supported-row": "Set the pad to support your chest; pull elbows behind you without lifting away from the support.",
  "pull-up": "Use a secure overhead grip; draw elbows toward your sides without swinging or jutting your chin forward.",
  "chin-up": "Grip with palms toward you; pull your upper chest toward the bar while keeping your legs still.",
  "lat-pulldown": "Secure thighs beneath the pads; draw the bar to the upper chest without pulling behind your neck.",
  "hip-thrust": "Set the bench below your shoulder blades and pad the bar; drive through flat feet and stop with ribs down.",
  "split-squat": "Set a long enough stance for balance; lower the rear knee toward the floor while keeping the front foot planted.",
  "cable-row": "Sit tall with feet supported; pull the handle toward your lower ribs without rocking your torso.",
  "leg-extension": "Align knees with the machine pivot and pad above the ankles; extend smoothly without kicking or lifting the hips.",
  "lying-seated-leg-curl": "Adjust the machine pivot to your knees; bend them while keeping the hips supported by the pad.",
  "cable-fly": "Set handles near chest height; bring your hands together in a wide hugging arc with softly bent elbows.",
  "pec-deck": "Set the seat so elbows are near chest height; bring the pads together without rolling the shoulders forward.",
  "lateral-raise": "Hold light bells by your sides; raise softly bent elbows outward to a comfortable height without shrugging.",
  "rear-delt-fly": "Support or hinge your torso; open the arms sideways with soft elbows instead of heaving through the lower back.",
  "face-pull": "Set a rope around face height; draw it toward your forehead while separating the hands and keeping your neck relaxed.",
  "biceps-curl": "Hold upper arms beside your ribs; curl without swinging the hips, then lower the bells fully under control.",
  "hammer-curl": "Keep palms facing each other; bend the elbows while leaving the upper arms still beside your torso.",
  "reverse-curl": "Use palms facing down and a lighter load; curl while keeping wrists straight rather than letting them fold.",
  "triceps-pushdown": "Set a high cable and keep elbows beside your ribs; straighten the arms without leaning onto the handle.",
  "overhead-triceps-extension": "Hold the cable or bell behind your head with ribs down; extend the elbows without moving the upper arms.",
  "calf-raise": "Keep the forefoot securely supported; rise smoothly, pause, and lower the heel without bouncing the ankle.",
  "cable-crunch": "Kneel below a high rope and keep hands by your head; curl the ribs toward the pelvis rather than sitting back.",
  "pallof-press": "Stand side-on to a chest-height cable; press straight ahead and resist the pull without rotating your hips.",
  "farmer-s-walk": "Pick up equal loads with a braced trunk; walk a clear route with short steps and shoulders relaxed.",
  "dead-hang": "Use a secure bar and supported start; hang comfortably without forcing the shoulders into a painful position.",
  "reverse-wrist-curl": "Support forearms palms-down; lift the knuckles through the wrist while keeping the elbows still.",
  "wrist-roller": "Hold the roller steadily at a comfortable height; alternate wrist turns and unwind without dropping the load.",
  "band-external-rotation": "Keep your elbow bent beside the ribs with a small towel under it; rotate the hand outward without twisting your trunk.",
  "cable-external-rotation": "Set a light cable at elbow height; keep the elbow beside your ribs as you rotate the hand outward.",
  "band-pull-apart": "Hold a light band at chest height; open the arms until the band approaches your chest without flaring the ribs.",
  "y-raise": "Use light weights with chest support; raise arms diagonally into a Y with thumbs upward and a relaxed neck.",
  "scap-push-up": "Keep elbows straight in a supported plank; let shoulder blades glide together, then push the floor away.",
  "wall-slide": "Rest forearms on the wall with ribs down; slide upward only while the shoulder movement stays comfortable.",
  "serratus-cable-punch": "Hold a light cable at chest height; reach forward through the shoulder blade without rotating your trunk.",
  "crosstrainer-easy": "Place feet fully on the pedals; begin slowly and keep your torso tall while legs and handles move smoothly.",
  "crosstrainer-intervals": "Start with an easy ramp; alternate controlled efforts and easy recovery without bouncing on the pedals.",
  "easy-run": "Begin with a walk or easy jog; use relaxed shoulders and short comfortable strides at conversational effort.",
  "tempo-run": "Warm up easily first; settle into a controlled sustained pace without turning the opening minutes into a sprint.",
  "run-intervals": "Warm up first and choose a clear route; alternate repeatable fast efforts with genuinely easy recoveries.",
  "walk": "Choose supportive shoes and a clear route; walk tall at a comfortable pace with relaxed arms.",
  "sauna": "Choose a comfortable lower bench, start with a short exposure, and leave promptly if you feel unwell.",
  "cold-shower": "Begin with tolerable cool water and breathe steadily; stop if you feel dizzy or cannot control your breathing.",
  "contrast-sauna-cold-shower": "Keep both exposures modest, move slowly between them, and stop the contrast if you feel lightheaded."
};

export function enrichExercise(exercise: Exercise): Exercise {
  if (namedCues[exercise.id]) exercise = { ...exercise, techniqueCues: [namedCues[exercise.id], ...exercise.techniqueCues.filter((cue) => cue !== "Control the eccentric" && cue !== "Keep two reps in reserve unless planned")] };
  const mobility = exercise.category === "mobility";
  const cardioType = exercise.cardioType ?? (exercise.category === "cardio" ? exercise.id.includes("run") ? "running" : exercise.id === "walk" ? "walking" : exercise.id.includes("cycl") || exercise.id.includes("bike") ? "cycling" : exercise.id === "rowing" ? "rowing" : exercise.id === "skierg" ? "skiErg" : exercise.id === "stair-climber" ? "stairClimber" : "crosstrainer" : undefined);
  const cue = exercise.techniqueCues[0];
  const guidance: ExerciseGuidance = {
    setup: `${exercise.name}: ${setupByPattern[exercise.movementPattern]}`,
    execution: exercise.techniqueCues[0] === "Control the eccentric" ? [specificCue(exercise), "Return under control and reset your position before repeating."] : [...exercise.techniqueCues, "Return smoothly; keep the same comfortable range on each repetition."],
    breathing: mobility ? "Breathe slowly throughout; ease out of the position as you exhale." : cardioType ? "Breathe rhythmically; keep your pace conversational for easy work." : exercise.mainLift ? "Take a breath and brace before each repetition; reset your breath between repetitions." : "Exhale through the effort and inhale on the return; avoid prolonged breath holding.",
    mistakes: [mobility ? "Forcing the joint to reach a larger range." : cardioType ? "Increasing intensity before technique feels repeatable." : "Using momentum or changing body position to finish a repetition.", exercise.warnings[0] ?? "Continuing when movement causes pain rather than ordinary effort."],
    tips: [cue === "Control the eccentric" ? specificCue(exercise) : cue, mobility ? "A gentle stretch is enough; stop short of pinching or pain." : "Start with an easy practice effort before increasing difficulty."],
    sourceUrl: cardioType === "rowing" ? "https://www.concept2.com/training/rowing-technique" : cardioType === "skiErg" ? "https://www.concept2.com/training/skierg-technique" : "https://www.acefitness.org/resources/everyone/exercise-library/"
  };
  const doseUnit = exercise.doseUnit ?? (cardioType || exercise.id === "sauna" ? "minutes" : /stretch|hang|hold/.test(exercise.id) || ["front-plank", "side-plank", "cold-shower"].includes(exercise.id) ? "seconds" : exercise.movementPattern === "carry" || exercise.id === "sled-push" ? "meters" : "reps");
  return { ...exercise, cardioType, doseUnit, guidance: exercise.guidance ?? guidance, techniqueCues: exercise.techniqueCues[0] === "Control the eccentric" ? guidance.execution : exercise.techniqueCues };
}

function specificCue(exercise: Exercise) {
  const cues: Partial<Record<MovementPattern, string>> = {
    squat: "Bend hips and knees together; keep knees tracking in the direction of your toes.", hinge: "Send hips backward with a soft knee; stand without leaning beyond upright.", horizontalPush: "Lower toward chest height with forearms aligned, then press without shrugging.", verticalPush: "Press upward without leaning back; lower to a comfortable shoulder position.", horizontalPull: "Lead the pull with your elbows; keep the torso still and control the reach.", verticalPull: "Draw elbows toward your sides; avoid swinging or pulling behind your neck.", singleLeg: "Lower through the working leg; keep the pelvis level and foot fully supported.", armIsolation: exercise.primaryMuscles.includes("triceps") ? "Extend the elbow while keeping the upper arm still; return without flaring the ribs." : exercise.primaryMuscles.includes("forearmsGrip") ? "Support the forearms; move at the wrist without swinging the elbows." : "Bend the elbow while keeping the upper arm still; lower without swinging the torso.", shoulderIsolation: "Lead with the elbows through a comfortable arc without shrugging your shoulders.", core: "Brace before moving; keep the pelvis controlled rather than borrowing motion from your lower back.", calf: "Lift through the balls of the feet, pause briefly, then lower the heels slowly.", carry: "Stand tall with a secure grip; take measured steps without leaning or shrugging.", prehab: "Use a light resistance; move the shoulder blade smoothly without hiking the shoulder.", cardio: "Start at a conversational effort and use smooth, repeatable movement.", recovery: "Move gently through a comfortable range without bouncing or forcing the end position."
  };
  return cues[exercise.movementPattern]!;
}

export const expandedExercises: Exercise[] = movements.map(([name, category, movementPattern, primaryMuscles, equipment, cue]) => {
  const mobility = category === "mobility";
  const cardio = category === "cardio";
  const explosive = ["Box jump", "Medicine ball chest pass", "Kettlebell swing"].includes(name);
  return enrichExercise({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/g, ""), name, category, movementPattern, primaryMuscles, secondaryMuscles: [], equipment: equipment.split(", "), difficulty: explosive ? "technical" : mobility ? "easy" : "medium", goals: mobility ? ["recovery", "prehab"] : cardio ? ["endurance"] : explosive ? ["explosive"] : ["strength", "hypertrophy"], suitableForDropsets: !mobility && !cardio && movementPattern === "armIsolation", suitableForSupersets: !cardio && !explosive, mainLift: false, suggestedRepRange: cardio ? [10, 30] : /stretch|plank|hold/.test(name.toLowerCase()) ? [20, 40] : explosive ? [3, 5] : mobility ? [5, 8] : [8, 12], suggestedRestSeconds: mobility || cardio ? [0, 0] : explosive ? [120, 180] : [60, 120], substitutions: [], techniqueCues: [cue], warnings: [explosive ? "Keep repetitions crisp; stop when landing or speed deteriorates." : "Stop or adjust if the movement causes pain."], riskLevel: explosive ? "medium" : "low", gentleWhenIll: mobility && ["Ankle rocks", "Cat-cow", "Thoracic open book", "Shoulder controlled circles"].includes(name) });
});
