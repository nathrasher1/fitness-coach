/*
 * How-to cards for every built-in exercise, shared by the server (require) and the
 * browser (window.ExerciseGuide). Plain language, written for lifters, checked against
 * standard coaching references (NSCA Essentials of Strength Training and Conditioning,
 * ACSM resistance training guidance). Each card: setup, steps, key cues, common
 * mistakes, and safety notes. Pictures and equipment come from client/lib/exerciseMedia.js.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ExerciseGuide = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const G = {};
  const add = (name, setup, steps, cues, mistakes, safety) => { G[name] = { setup, steps, cues, mistakes, safety }; };
  const copy = (name, from, patch = {}) => { G[name] = { ...G[from], ...patch }; };

  // ---------- Squat pattern ----------
  add('Back Squat',
    ['Set the bar in a rack at about armpit height, with safety bars just below your lowest squat depth.', 'Step under the bar and rest it on your upper back (on the meaty part of the traps, not your neck). Grip just outside your shoulders.', 'Stand up to unrack, take two or three small steps back, and set your feet about shoulder width with toes turned out slightly.'],
    ['Take a big breath into your belly and brace as if about to be poked in the stomach.', 'Sit down and back between your hips, letting your knees travel forward over your toes in line with your feet.', 'Go as deep as you can while keeping a neutral spine and heels down (thighs at least parallel if mobility allows).', 'Drive up through your whole foot, keeping your chest and hips rising together. Breathe out near the top.'],
    ['Knees track over your toes.', 'Whole foot stays planted: big toe, little toe, heel.', 'Chest and hips rise at the same speed.'],
    ['Knees caving inward on the way up.', 'Heels lifting or weight shifting onto the toes.', 'Hips shooting up first so it turns into a good morning.', 'Losing the brace and rounding the lower back at the bottom.'],
    ['Always squat heavy sets inside a rack with safety bars set, or with a trained spotter.', 'Stop if you feel sharp pain in the knees, hips, or back. A dull muscle burn is normal; joint pain is not.'])
  add('Front Squat',
    ['Set the bar in a rack at about upper-chest height with safeties just below your lowest depth.', 'Step in so the bar rests on the front of your shoulders, close to your throat. Use a clean grip (fingertips under the bar, elbows high) or cross your arms.', 'Unrack, step back, feet about shoulder width, toes slightly out.'],
    ['Brace your trunk and lift your elbows so your upper arms are close to parallel with the floor.', 'Sit straight down between your heels, keeping your torso tall.', 'Reach full depth with your elbows still high.', 'Stand up by driving through the whole foot and pushing your elbows up.'],
    ['Elbows up the whole time.', 'Torso stays tall, like your back is against a wall.', 'Knees forward and out over the toes.'],
    ['Elbows dropping, which rolls the bar forward.', 'Gripping the bar tightly with the palms instead of letting it sit on the shoulders.', 'Rising on the toes.'],
    ['If you lose the bar, push it forward and step back; keep safeties set.', 'Wrist discomfort in the rack position usually eases with a wider grip, straps, or crossed arms.'])
  add('Safety Bar Squat',
    ['Set the safety squat bar in a rack at armpit height; the pads sit on your upper back and the handles come forward.', 'Hold the handles with both hands (or hold the rack lightly for balance).', 'Unrack, step back, feet about shoulder width, toes slightly out.'],
    ['Brace your trunk.', 'Squat down between your hips, keeping your chest up against the forward pull of the bar.', 'Reach a depth you can control with a neutral back.', 'Drive up through your whole foot, pushing your upper back into the pads.'],
    ['Push your upper back up into the bar.', 'Knees track over your toes.', 'Keep the handles pulled down so the bar stays put.'],
    ['Letting the bar tip you forward and round your upper back.', 'Knees caving inward.', 'Cutting depth short as the weight climbs.'],
    ['Useful when shoulder mobility or pain makes a straight bar hard to hold. Use safeties as with any squat.'])
  add('Goblet Squat',
    ['Hold one dumbbell vertically by the top end (or a kettlebell by the horns) against your chest.', 'Feet shoulder width or a little wider, toes slightly out.'],
    ['Brace and keep the weight touching your chest.', 'Sit down between your heels, letting your elbows travel inside your knees.', 'Go as deep as you can with a flat back and heels down.', 'Stand up by pushing the floor away.'],
    ['Weight stays glued to your chest.', 'Elbows inside the knees at the bottom.', 'Tall chest.'],
    ['Letting the weight drift away from the body.', 'Heels lifting.', 'Rounding the back to get lower.'],
    ['A great way to learn the squat. If depth is limited, squat to a box first.'])
  add('Hack Squat',
    ['Step into the machine with your back flat on the pad and shoulders under the shoulder pads.', 'Place your feet about shoulder width in the middle of the platform, toes slightly out.', 'Stand up to release the safety handles.'],
    ['Brace and lower under control by bending your knees and hips.', 'Go as deep as you can while your lower back stays on the pad.', 'Press through your whole foot to stand back up, stopping just short of locking the knees hard.'],
    ['Back and hips stay on the pad.', 'Knees follow your toes.', 'Slow on the way down.'],
    ['Heels lifting off the platform.', 'Hips peeling off the pad at the bottom.', 'Bouncing out of the bottom.'],
    ['Re-engage the safety handles before stepping out. Higher foot placement shifts work to the hips and eases knee load.'])
  add('Leg Press',
    ['Sit with your back and hips flat against the pad.', 'Place your feet about shoulder width in the middle of the platform, toes slightly out.', 'Press the platform up and release the safety handles.'],
    ['Lower the platform under control by bending your knees toward your chest.', 'Stop when your hips start to lift or your lower back starts to round off the pad.', 'Press back up through your whole foot without slamming your knees straight.'],
    ['Lower back stays pressed into the pad.', 'Knees in line with your toes.', 'Control the lowering.'],
    ['Going so deep that the hips curl up off the seat.', 'Locking the knees hard at the top.', 'Pushing through the toes only.'],
    ['Always re-lock the safety handles before getting out. Never put your hands on your knees to push.'])
  copy('45-Degree Leg Press', 'Leg Press')
  add('Horizontal Seated Leg Press',
    ['Adjust the seat so your knees are bent to about 90 degrees with your feet on the platform.', 'Feet shoulder width, middle of the plate. Hold the side handles.'],
    ['Press the platform away by straightening your knees and hips.', 'Stop just short of locking out.', 'Return slowly until your knees are back near 90 degrees.'],
    ['Back stays against the pad.', 'Knees track over toes.', 'Smooth and controlled.'],
    ['Snapping the knees straight.', 'Letting the weight stack crash at the bottom.', 'Knees caving inward.'],
    ['A good leg press option for beginners and for building up after time off.'])
  add('Single-Leg Leg Press',
    ['Set up as for a normal leg press, then place one foot in the middle of the platform. Rest the other foot on the frame or floor.', 'Use about a third to half of your two-leg weight to start.'],
    ['Release the safeties and lower the platform under control.', 'Stop when your hip starts to lift or your knee drifts inward.', 'Press back up through your whole foot. Finish all reps, then switch legs.'],
    ['Knee follows the middle toes.', 'Hips stay level on the pad.', 'Same depth on both legs.'],
    ['Letting the knee cave in.', 'Twisting the pelvis to push.', 'Using too much load and shortening range.'],
    ['Good for finding and evening out side-to-side differences. Re-lock the safeties before getting off.'])
  add('Pendulum Squat',
    ['Stand on the platform with your back against the pad and shoulders under the pads.', 'Feet about shoulder width, slightly forward on the platform.', 'Release the safety lever.'],
    ['Brace and bend your knees to swing down along the machine\'s arc.', 'Go as deep as you can with your back flat on the pad.', 'Drive back up through your whole foot.'],
    ['Back stays on the pad.', 'Knees forward over the toes.', 'Steady tempo.'],
    ['Heels lifting.', 'Cutting the range short.', 'Bouncing at the bottom.'],
    ['Engage the safety stop before stepping out.'])
  add('Belt Squat',
    ['Attach the belt around your hips, standing on the platform with feet about shoulder width.', 'Hold the front handles lightly for balance and release the stop.'],
    ['Squat down by bending your knees and hips, letting the weight hang from your hips.', 'Go as deep as you can control with a tall chest.', 'Stand up by driving through your whole foot.'],
    ['Hips under the load.', 'Knees track over toes.', 'Chest tall.'],
    ['Pulling hard on the handles to stand up.', 'Knees caving inward.', 'Partial reps.'],
    ['Loads the legs without putting weight on the spine, which makes it a good option when back pain limits barbell squats.'])
  add('V-Squat Machine',
    ['Step in with your back against the pad and shoulders under the pads.', 'Feet shoulder width on the platform, toes slightly out.', 'Release the safety.'],
    ['Brace and lower by bending your knees and hips.', 'Go as deep as you can with your back flat.', 'Press back up through your whole foot.'],
    ['Back on the pad.', 'Knees follow toes.', 'Control the lowering.'],
    ['Heels lifting.', 'Hips peeling off the pad.', 'Locking out hard.'],
    ['Re-engage the safety before stepping out.'])
  add('Smith Machine Back Squat',
    ['Set the bar at armpit height and set the safety stops just below your lowest depth.', 'Step under so the bar sits on your upper back, feet slightly in front of the bar, about shoulder width.', 'Twist the bar to unhook it.'],
    ['Brace and sit down between your hips.', 'Reach a depth you can control with a neutral spine.', 'Drive up through your whole foot and re-hook the bar at the end of the set.'],
    ['Feet a little forward so you sit straight down.', 'Knees follow toes.', 'Brace before every rep.'],
    ['Feet directly under the bar, which pushes the knees far forward.', 'Forgetting to set the stops.', 'Bouncing.'],
    ['The fixed bar path feels stable but does not train balance. Always set the stops.'])
  add('Smith Machine Front Squat',
    ['Set the bar at upper-chest height with stops below your lowest depth.', 'Rest the bar on the front of your shoulders with elbows high or arms crossed.', 'Feet about shoulder width, a little in front of the bar. Unhook the bar.'],
    ['Brace and sit straight down.', 'Keep your elbows high and torso tall.', 'Drive up through your whole foot.'],
    ['Elbows up.', 'Tall torso.', 'Knees track over toes.'],
    ['Elbows dropping.', 'Heels lifting.', 'Forgetting to set the stops.'],
    ['Set the stops before every set.'])
  add('Bulgarian Split Squat',
    ['Stand about two feet in front of a knee-high bench, facing away from it.', 'Place the top of your back foot on the bench. Hold dumbbells at your sides if using weight.'],
    ['Brace and lower straight down by bending the front knee and hip.', 'Go until your back knee is just above the floor or your front thigh is about parallel.', 'Push through the front foot to stand back up. Finish all reps, then switch legs.'],
    ['Most of your weight on the front foot.', 'Front knee tracks over the middle toes.', 'Slight forward lean is fine.'],
    ['Standing too close to the bench so the front heel lifts.', 'Front knee caving inward.', 'Pushing off the back foot.'],
    ['Start with bodyweight to find your balance and stance. Hold a rack for balance if needed.'])
  add('Walking Lunge',
    ['Stand tall with dumbbells at your sides (or bodyweight, or a barbell on your upper back).', 'Have a clear path of at least 10 steps.'],
    ['Take a long step forward and lower your back knee toward the floor.', 'Stop with the back knee just above the floor and the front shin roughly vertical.', 'Push through the front foot and bring the back leg forward into the next step.'],
    ['Torso tall.', 'Front knee over the middle toes.', 'Steady rhythm.'],
    ['Steps too short, so the front knee shoots far past the toes and the heel lifts.', 'Knee caving inward.', 'Banging the back knee into the floor.'],
    ['Count each leg as one rep or each pair as one; be consistent.'])
  add('Lateral Lunge',
    ['Stand with feet together, holding a dumbbell at your chest or none.', 'Clear space to your sides.'],
    ['Take a wide step to one side.', 'Sit your hips back and bend that knee while keeping the other leg straight.', 'Push off the bent leg to return to the start. Alternate sides or finish one side first.'],
    ['Hips back like sitting into a chair.', 'Both feet point forward.', 'Bent knee tracks over the toes.'],
    ['Letting the bent knee cave inward.', 'Rounding the back.', 'Heel of the working leg lifting.'],
    ['Go only as low as feels comfortable for your inner thigh on the straight leg.'])
  add('Step-Up',
    ['Stand facing a sturdy box or bench about knee height or lower. Hold dumbbells at your sides if using weight.'],
    ['Place one whole foot on the box.', 'Lean slightly forward and drive through that foot to stand up on the box.', 'Step down slowly with the other leg. Finish all reps, then switch legs.'],
    ['Push through the top foot, not the bottom one.', 'Knee tracks over the toes.', 'Control the step down.'],
    ['Pushing off the floor with the back leg.', 'Box so high that your hip hikes or back rounds.', 'Dropping down fast.'],
    ['Use a box that will not slide. Start low and raise the height as you get stronger.'])
  add('Smith Machine Split Squat',
    ['Set the bar on your upper back in a split stance: one foot forward, the other back on the ball of the foot.', 'Set the stops just above the lowest point. Unhook the bar.'],
    ['Lower straight down by bending both knees.', 'Stop with the back knee just above the floor.', 'Drive through the front foot to stand. Finish all reps, then switch legs.'],
    ['Weight mostly on the front foot.', 'Torso tall.', 'Front knee over the middle toes.'],
    ['Stance too short.', 'Front heel lifting.', 'Knee caving inward.'],
    ['Set the stops every time.'])
  add('Smith Machine Lunge',
    ['Set the bar on your upper back and set the stops just above the lowest point.', 'Stand with feet hip width under the bar.'],
    ['Step one foot back and lower until the back knee is just above the floor.', 'Push through the front foot to return to standing.', 'Alternate legs or finish one side first.'],
    ['Torso tall.', 'Front knee over the middle toes.', 'Controlled step.'],
    ['Steps too short.', 'Knee caving in.', 'Front heel lifting.'],
    ['Reverse lunges are usually easier on the knees than forward lunges.'])

  // ---------- Hinge ----------
  add('Conventional Deadlift',
    ['Stand with the bar over your mid-foot, feet about hip width.', 'Bend down and grip the bar just outside your legs.', 'Bring your shins to the bar, push your chest up, and pull the slack out of the bar so your back is flat.'],
    ['Take a big breath and brace.', 'Push the floor away with your legs, keeping the bar against your legs.', 'Once the bar passes your knees, push your hips forward to stand tall.', 'Lower by pushing your hips back first, then bend your knees once the bar passes them.'],
    ['Bar stays in contact with your legs.', 'Chest and hips rise together off the floor.', 'Squeeze your glutes to finish; do not lean back.'],
    ['Rounding the lower back.', 'Hips shooting up first so the legs straighten before the bar moves.', 'Bar drifting away from the body.', 'Leaning back hard at the top.'],
    ['Reset each rep if your back starts to round. Stop for sharp or shooting pain, numbness, or tingling down the leg.'])
  add('Sumo Deadlift',
    ['Take a wide stance with toes turned out and the bar over your mid-foot.', 'Grip the bar inside your legs, arms straight down.', 'Push your knees out over your toes, chest up, and pull the slack out of the bar.'],
    ['Brace hard.', 'Push the floor apart with your feet as you stand.', 'Push your hips forward to lock out.', 'Lower under control along the same path.'],
    ['Knees pushed out over the toes.', 'Chest up, back flat.', 'Bar close to the body.'],
    ['Knees caving in.', 'Hips rising before the bar moves.', 'Stance so wide your hips cannot get close to the bar.'],
    ['Warm up the hips and inner thighs first. Stop for groin or hip pain.'])
  add('Trap Bar Deadlift',
    ['Stand in the center of the trap bar, feet about hip width.', 'Bend down and grab the handles in the middle.', 'Flatten your back with chest up and hips a little lower than a regular deadlift.'],
    ['Brace and push the floor away.', 'Stand tall, finishing with hips and knees straight.', 'Lower by bending hips and knees together.'],
    ['Push through the whole foot.', 'Arms long, shoulders down.', 'Back flat throughout.'],
    ['Rounding the back.', 'Hitching or leaning back at the top.', 'Standing off-center so the bar tips.'],
    ['Often the easiest deadlift to learn and kinder on the lower back than a straight bar.'])
  add('Romanian Deadlift',
    ['Start standing tall holding the bar (or dumbbells) at hip height with a shoulder-width grip.', 'Feet about hip width, knees slightly bent.'],
    ['Push your hips back and let the bar slide down your thighs.', 'Keep your back flat and knees soft (they barely bend more).', 'Lower until you feel a strong hamstring stretch, usually just below the knee.', 'Push your hips forward to stand back up.'],
    ['Hips back, not down.', 'Bar close to your legs.', 'Neutral neck: look at the floor a few feet ahead.'],
    ['Rounding the back to reach lower.', 'Bending the knees so it becomes a squat.', 'Letting the bar drift forward.'],
    ['Range of motion is set by your hamstring flexibility; only go as low as your back stays flat.'])
  add('Smith Machine Romanian Deadlift',
    ['Set the bar at mid-thigh, unhook it and stand tall holding it with a shoulder-width grip.', 'Feet hip width under the bar, knees slightly bent. Set the stops below your lowest point.'],
    ['Push your hips back and let the bar slide down your thighs.', 'Lower until you feel a strong hamstring stretch with a flat back.', 'Drive your hips forward to stand.'],
    ['Hips back.', 'Bar close to the legs.', 'Back flat.'],
    ['Rounding the back.', 'Squatting the weight.', 'Standing too far from the bar.'],
    ['Same safety rules as the free-weight version.'])
  add('Kettlebell Swing',
    ['Stand with feet a little wider than shoulder width, kettlebell about a foot in front of you.', 'Hinge down with a flat back and grab the handle with both hands.'],
    ['Hike the kettlebell back between your legs, high on the thighs.', 'Snap your hips forward to stand tall, letting the bell float up to about chest height.', 'Let the bell fall back and hinge to receive it, then repeat.'],
    ['It is a hip hinge, not a squat.', 'Arms are just ropes; the hips do the work.', 'Stand tall and squeeze the glutes at the top.'],
    ['Squatting instead of hinging.', 'Lifting with the arms or shoulders.', 'Leaning back at the top.', 'Rounding the back at the bottom.'],
    ['Clear the space around you. Learn the hinge with a light bell before going heavy.'])
  add('Good Morning',
    ['Set a light barbell on your upper back like a back squat.', 'Feet hip width, knees slightly bent.'],
    ['Brace and push your hips back, bending forward from the hips with a flat back.', 'Lower until your torso is close to parallel or you feel a strong hamstring stretch.', 'Drive your hips forward to stand.'],
    ['Hips back.', 'Back flat, chest proud.', 'Soft knees.'],
    ['Rounding the lower back.', 'Going too heavy too soon.', 'Bending the knees a lot.'],
    ['Start very light. This loads the lower back more than most hinge exercises.'])
  add('Hip Thrust',
    ['Sit on the floor with your upper back against a bench edge (just below the shoulder blades).', 'Roll a padded barbell over your hips. Bend your knees with feet flat, about hip width.'],
    ['Brace and drive through your heels to lift your hips.', 'Finish with your shins vertical and hips in line with your shoulders and knees.', 'Squeeze your glutes for a second, then lower under control.'],
    ['Chin tucked, ribs down.', 'Push through the heels.', 'Shins vertical at the top.'],
    ['Overarching the lower back at the top.', 'Feet too far out (hamstrings take over) or too close (quads take over).', 'Not reaching full hip extension.'],
    ['Use a bar pad. Make sure the bench will not slide.'])
  add('Hip Thrust Machine',
    ['Sit on the machine with your upper back on the pad and the belt or pad over your hips.', 'Feet flat, about hip width, so your shins are vertical at the top.'],
    ['Drive through your heels to lift your hips.', 'Squeeze your glutes at the top for a second.', 'Lower under control.'],
    ['Chin tucked, ribs down.', 'Push through the heels.', 'Full hip extension.'],
    ['Arching the lower back to get higher.', 'Bouncing at the bottom.', 'Feet too far forward or back.'],
    ['Adjust the pad so it sits on the hips, not the stomach.'])
  add('Smith Machine Hip Thrust',
    ['Place a bench parallel to the Smith bar. Sit with your upper back on the bench and the padded bar over your hips.', 'Feet flat, about hip width. Set the stops just below the bottom position.'],
    ['Unhook the bar and drive through your heels to lift your hips.', 'Squeeze your glutes at the top.', 'Lower under control.'],
    ['Chin tucked.', 'Shins vertical at the top.', 'Glutes do the work.'],
    ['Overarching the back.', 'No bar pad.', 'Partial range.'],
    ['Use a bar pad and set the stops.'])
  add('Back Extension',
    ['Set the pad of the 45-degree back extension so the top edge is just below your hip crease.', 'Hook your heels under the foot pads and cross your arms over your chest.'],
    ['Hinge forward at the hips with a neutral back.', 'Lower until you feel a hamstring stretch.', 'Raise your torso by squeezing your glutes until your body is in a straight line.'],
    ['Move from the hips.', 'Stop at a straight line.', 'Squeeze the glutes at the top.'],
    ['Pad too high so you bend at the waist.', 'Swinging up and overarching the lower back.', 'Jerking the movement.'],
    ['Do not hyperextend at the top. Add weight only once you can do 15 smooth reps.'])
  add('Reverse Hyperextension Machine',
    ['Lie face down on the pad with your hips at the edge and legs hanging down.', 'Hook the strap or roller behind your ankles and grip the handles.'],
    ['Squeeze your glutes to lift your legs until they are in line with your body.', 'Lower under control.'],
    ['Lift with the glutes.', 'Stop at a straight line.', 'Smooth tempo.'],
    ['Swinging the weight with momentum.', 'Overarching the back at the top.', 'Going too heavy.'],
    ['Start light and keep the motion controlled.'])
  add('Cable Pull-Through',
    ['Attach a rope to a low cable. Face away from the stack and grab the rope between your legs.', 'Walk forward a few steps until the weight lifts, feet a little wider than hip width.'],
    ['Hinge back, letting the rope pull your hands between your legs.', 'Keep your back flat and knees soft.', 'Drive your hips forward to stand tall and squeeze your glutes.'],
    ['Hips back.', 'Arms stay long.', 'Squeeze the glutes to finish.'],
    ['Squatting instead of hinging.', 'Pulling with the arms.', 'Leaning back at the top.'],
    ['A low-risk way to learn the hip hinge.'])

  // ---------- Leg isolation ----------
  add('Leg Curl',
    ['Lie face down on the machine with your knees just off the bench edge and lined up with the machine pivot.', 'Set the ankle pad just above your heels. Hold the handles.'],
    ['Curl your heels toward your glutes as far as you can.', 'Pause briefly.', 'Lower under control until your knees are almost straight.'],
    ['Hips stay down on the pad.', 'Slow on the way down.', 'Full range.'],
    ['Lifting the hips to cheat the weight up.', 'Dropping the weight.', 'Knees misaligned with the pivot.'],
    ['Start lighter than you think; hamstring cramps are common at first.'])
  copy('Lying Leg Curl', 'Leg Curl')
  add('Seated Leg Curl',
    ['Sit with your back against the pad and knees lined up with the machine pivot.', 'Lower the thigh pad onto your thighs just above the knees. Ankle pad sits just above your heels.'],
    ['Curl your heels down and back as far as you can.', 'Pause briefly.', 'Return slowly until your knees are almost straight.'],
    ['Thigh pad snug.', 'Control the return.', 'Full range.'],
    ['Thigh pad loose so you lift off the seat.', 'Rushing reps.', 'Partial range.'],
    ['The seated version trains the hamstrings at a longer length, which can be very effective.'])
  add('Standing Leg Curl',
    ['Stand facing the machine with your thigh against the pad and knee lined up with the pivot.', 'Set the ankle pad just above your heel. Hold the handles.'],
    ['Curl your heel toward your glute.', 'Pause briefly.', 'Lower under control. Finish all reps, then switch legs.'],
    ['Hips stay square.', 'Standing leg slightly bent.', 'Slow lowering.'],
    ['Twisting the hips.', 'Arching the lower back.', 'Swinging the weight.'],
    ['Good for working each leg on its own.'])
  add('Leg Extension',
    ['Sit with your back against the pad and knees lined up with the machine pivot.', 'Set the shin pad just above your ankles. Hold the handles.'],
    ['Straighten your knees until your legs are nearly straight.', 'Squeeze your thighs for a moment.', 'Lower under control.'],
    ['Knees lined up with the pivot.', 'Smooth, no kicking.', 'Control the lowering.'],
    ['Kicking the weight up.', 'Lifting the hips off the seat.', 'Dropping the weight.'],
    ['If you have kneecap pain, a shorter range (stopping before the last bit of bend) is often more comfortable.'])
  add('Hip Abductor Machine',
    ['Sit with your back against the pad and the pads on the outside of your knees.', 'Start with your legs together.'],
    ['Push your knees apart as far as is comfortable.', 'Pause briefly.', 'Return slowly without letting the weights touch.'],
    ['Sit tall.', 'Push with the outside of the hips.', 'Slow return.'],
    ['Bouncing the weight.', 'Rocking the torso.', 'Using too much weight with a tiny range.'],
    ['Leaning slightly forward targets the glutes more.'])
  add('Hip Adductor Machine',
    ['Sit with your back against the pad and the pads on the inside of your knees.', 'Set the start width to a comfortable stretch, not a strain.'],
    ['Squeeze your knees together.', 'Pause briefly.', 'Return slowly to the start.'],
    ['Sit tall.', 'Control the stretch.', 'Smooth reps.'],
    ['Starting with the legs too wide.', 'Snapping the legs together.', 'Bouncing out of the stretch.'],
    ['Stop for any sharp groin pain.'])
  add('Glute Kickback Machine',
    ['Set up on the machine with your chest on the pad (or hands on the handles) and one foot on the platform.', 'Keep your standing knee slightly bent.'],
    ['Push the platform back by straightening your hip.', 'Squeeze your glute at the top.', 'Return under control. Finish all reps, then switch legs.'],
    ['Move from the hip.', 'Keep your back flat.', 'Pause at the top.'],
    ['Arching the lower back to kick higher.', 'Swinging the leg.', 'Twisting the hips open.'],
    ['Stop at the point your back starts to arch.'])
  add('Cable Glute Kickback',
    ['Attach an ankle cuff to a low cable and strap it around one ankle.', 'Face the stack and hold the frame, leaning slightly forward.'],
    ['Kick the strapped leg straight back by squeezing your glute.', 'Pause at the top.', 'Return under control. Finish all reps, then switch legs.'],
    ['Move from the hip.', 'Back stays flat.', 'Slow return.'],
    ['Arching the lower back.', 'Swinging.', 'Rotating the hips open.'],
    ['Light weight and strict form work best.'])
  add('Cable Hip Abduction',
    ['Attach an ankle cuff to a low cable around your outside ankle (the leg farther from the stack).', 'Stand side-on to the stack and hold the frame.'],
    ['Lift the strapped leg out to the side.', 'Pause, then return slowly across the front of the standing leg.', 'Finish all reps, then switch legs.'],
    ['Torso stays upright.', 'Toes point forward.', 'Controlled.'],
    ['Leaning away to lift higher.', 'Turning the toes up toward the ceiling.', 'Swinging.'],
    ['The range is small; that is normal.'])
  add('Calf Raise',
    ['Stand with the balls of your feet on a step or the machine platform, heels hanging off.', 'Hold dumbbells, a bar, or the machine shoulder pads. Knees straight but not locked.'],
    ['Lower your heels slowly until you feel a calf stretch.', 'Pause for a second at the bottom.', 'Rise as high as you can onto the balls of your feet and pause.'],
    ['Full stretch, full height.', 'Pause at the bottom to remove bounce.', 'Push through the big toe.'],
    ['Bouncing through short reps.', 'Rolling onto the outside of the foot.', 'Bending the knees to push.'],
    ['Hold something for balance if needed.'])
  copy('Standing Calf Raise Machine', 'Calf Raise', { setup: ['Set the shoulder pads so you have to bend your knees slightly to get under them.', 'Balls of your feet on the platform edge, heels hanging off.'] })
  add('Seated Calf Raise Machine',
    ['Sit with the balls of your feet on the platform and the knee pad snug on your lower thighs.', 'Release the safety lever.'],
    ['Lower your heels slowly into a full stretch.', 'Pause at the bottom.', 'Push up as high as you can and pause.'],
    ['Full range.', 'Pause at the bottom.', 'Slow lowering.'],
    ['Bouncing.', 'Partial reps.', 'Pad too loose.'],
    ['Bent-knee raises work the soleus, the deeper calf muscle. Re-engage the safety before getting out.'])
  add('Donkey Calf Raise Machine',
    ['Step into the machine and bend forward at the hips, resting your hips or lower back under the pad.', 'Balls of your feet on the platform edge, heels hanging off.'],
    ['Lower your heels slowly into a deep stretch.', 'Pause at the bottom.', 'Rise as high as you can.'],
    ['Full stretch.', 'Knees nearly straight.', 'Pause at the top.'],
    ['Bouncing.', 'Rounding the back.', 'Half reps.'],
    ['Keep your back flat while bent over.'])
  add('Smith Machine Calf Raise',
    ['Place a step or plate under the bar. Set the bar on your upper back and stand with the balls of your feet on the step.', 'Unhook the bar.'],
    ['Lower your heels into a stretch.', 'Pause.', 'Rise as high as you can and pause.'],
    ['Full range.', 'Tall posture.', 'Controlled tempo.'],
    ['Bouncing.', 'Step sliding.', 'Bending the knees.'],
    ['Make sure the step is stable before loading the bar.'])

  // ---------- Horizontal push ----------
  add('Bench Press',
    ['Lie on the bench with your eyes under the bar. Feet flat on the floor.', 'Grip the bar a little wider than shoulder width. Squeeze your shoulder blades together and down.', 'Set the safety arms just below chest height, or have a spotter.'],
    ['Unrack the bar and hold it over your shoulders with straight arms.', 'Lower it to your lower chest, with elbows at roughly 45 to 70 degrees from your body.', 'Touch lightly, then press back up and slightly back toward the rack.'],
    ['Shoulder blades pinched and down.', 'Wrists stacked over elbows.', 'Feet planted, butt on the bench.'],
    ['Flaring the elbows straight out to the sides.', 'Bouncing the bar off the chest.', 'Lifting the hips off the bench.', 'Wrists bent back.'],
    ['Never bench heavy without a spotter or safety arms. Do not use a thumbless grip.'])
  add('Incline Bench Press',
    ['Set the bench to about 30 to 45 degrees. Lie back with your eyes under the bar.', 'Grip a little wider than shoulder width, shoulder blades squeezed together and down.', 'Set safeties or have a spotter.'],
    ['Unrack and hold the bar over your shoulders.', 'Lower to your upper chest, just below the collarbones.', 'Press back up.'],
    ['Shoulder blades back.', 'Elbows slightly tucked.', 'Feet planted.'],
    ['Bench set too steep, turning it into a shoulder press.', 'Elbows flared.', 'Bouncing.'],
    ['Use a spotter or safeties for heavy sets.'])
  add('Dumbbell Bench Press',
    ['Sit on the end of a bench with the dumbbells on your thighs.', 'Lie back, bringing the dumbbells to your chest. Feet flat, shoulder blades squeezed together and down.'],
    ['Press the dumbbells up over your chest until your arms are straight.', 'Lower slowly until they are about level with your chest.', 'Press back up.'],
    ['Wrists over elbows.', 'Elbows at about 45 degrees.', 'Control the bottom.'],
    ['Lowering too deep and straining the front of the shoulder.', 'Clanging the dumbbells together.', 'Flaring the elbows.'],
    ['To finish, bring the dumbbells to your chest and sit up with them on your thighs instead of dropping them out wide.'])
  add('Incline Dumbbell Press',
    ['Set the bench to about 30 to 45 degrees. Sit with dumbbells on your thighs and lie back, bringing them to your shoulders.'],
    ['Press the dumbbells up over your upper chest.', 'Lower slowly until they are about level with your upper chest.', 'Press back up.'],
    ['Shoulder blades back.', 'Elbows slightly tucked.', 'Smooth path.'],
    ['Bench too steep.', 'Dropping into the bottom.', 'Arching off the bench.'],
    ['Use the same safe get-up as the flat dumbbell press.'])
  add('Push-Up',
    ['Place your hands on the floor a little wider than shoulder width, under your shoulders.', 'Step your feet back so your body forms a straight line from head to heels.'],
    ['Brace your trunk and squeeze your glutes.', 'Lower your chest toward the floor with elbows at about 45 degrees.', 'Push the floor away until your arms are straight.'],
    ['Straight line from head to heels.', 'Elbows angled back, not flared.', 'Chest leads, not the chin.'],
    ['Hips sagging or piking up.', 'Elbows flared straight out.', 'Partial reps.'],
    ['Make it easier with hands on a bench; harder with feet raised.'])
  add('Chest Press Machine',
    ['Adjust the seat so the handles line up with the middle of your chest.', 'Sit with your back against the pad and grip the handles.'],
    ['Press the handles forward until your arms are straight but not locked.', 'Return slowly until you feel a stretch across your chest.'],
    ['Shoulder blades against the pad.', 'Wrists straight.', 'Slow return.'],
    ['Seat too low or high.', 'Shoulders rolling forward.', 'Letting the stack crash.'],
    ['A safe way to press heavy without a spotter.'])
  copy('Plate-Loaded Chest Press', 'Chest Press Machine', { setup: ['Adjust the seat so the handles line up with the middle of your chest.', 'Load plates evenly on both sides. Sit with your back against the pad and grip the handles.'] })
  add('Incline Chest Press Machine',
    ['Adjust the seat so the handles line up with your upper chest.', 'Sit with your back against the pad and grip the handles.'],
    ['Press the handles up and forward until your arms are straight but not locked.', 'Return slowly.'],
    ['Shoulder blades back.', 'Wrists straight.', 'Controlled.'],
    ['Seat set wrong so it feels like a shoulder press.', 'Shoulders shrugging up.', 'Bouncing.'],
    ['Stop if you feel pinching at the front of the shoulder.'])
  copy('Plate-Loaded Incline Chest Press', 'Incline Chest Press Machine')
  add('Decline Chest Press Machine',
    ['Adjust the seat so the handles line up with your lower chest.', 'Sit with your back against the pad and grip the handles.'],
    ['Press the handles forward and slightly down until your arms are straight but not locked.', 'Return slowly.'],
    ['Shoulder blades back.', 'Wrists straight.', 'Controlled.'],
    ['Shoulders rolling forward.', 'Locking out hard.', 'Letting the weight crash.'],
    ['Often comfortable for people whose shoulders dislike flat pressing.'])
  add('Smith Machine Bench Press',
    ['Place a flat bench under the bar so the bar lines up with your lower chest.', 'Set the stops just above chest height. Grip a little wider than shoulder width.'],
    ['Unhook the bar.', 'Lower it to your lower chest.', 'Press back up and re-hook at the end.'],
    ['Shoulder blades back.', 'Elbows at about 45 degrees.', 'Feet planted.'],
    ['Bench in the wrong spot so the bar hits your neck or stomach.', 'Elbows flared.', 'No stops set.'],
    ['Set the stops every time.'])
  add('Smith Machine Incline Bench Press',
    ['Set an incline bench at 30 to 45 degrees under the bar so it lines up with your upper chest.', 'Set the stops just above chest height.'],
    ['Unhook the bar.', 'Lower to your upper chest.', 'Press back up.'],
    ['Shoulder blades back.', 'Elbows slightly tucked.', 'Controlled.'],
    ['Bench in the wrong spot.', 'Bench too steep.', 'Bouncing.'],
    ['Set the stops every time.'])
  add('Cable Fly',
    ['Set both pulleys at about shoulder height with single handles.', 'Stand in the middle with a staggered stance, a handle in each hand, arms out to the sides with a slight elbow bend.'],
    ['Bring your hands together in front of your chest in a wide hugging arc.', 'Squeeze your chest.', 'Return slowly until you feel a stretch, keeping the same elbow bend.'],
    ['Soft, fixed elbows.', 'Hug a big tree.', 'Slow return.'],
    ['Bending and straightening the elbows so it becomes a press.', 'Going too far back and straining the shoulder.', 'Too much weight.'],
    ['Stop the stretch where your shoulders feel comfortable.'])
  copy('Cable Crossover', 'Cable Fly', { setup: ['Set both pulleys high with single handles.', 'Stand in the middle with a staggered stance and lean slightly forward, arms out wide with a slight elbow bend.'], steps: ['Pull your hands down and together in front of your hips in a wide arc.', 'Squeeze your chest.', 'Return slowly until you feel a stretch.'] })
  copy('High Cable Fly', 'Cable Crossover')
  copy('Low Cable Fly', 'Cable Fly', { setup: ['Set both pulleys low with single handles.', 'Stand in the middle, arms down and out to the sides with a slight elbow bend.'], steps: ['Bring your hands up and together in front of your upper chest.', 'Squeeze your upper chest.', 'Lower slowly back out to the sides.'] })
  add('Dumbbell Fly',
    ['Lie on a flat bench holding dumbbells over your chest, palms facing each other, elbows slightly bent.'],
    ['Lower the dumbbells out to the sides in a wide arc, keeping the elbow bend fixed.', 'Stop when your upper arms reach about bench level.', 'Bring them back together over your chest.'],
    ['Fixed, soft elbows.', 'Wide arc.', 'Controlled stretch.'],
    ['Going too heavy and turning it into a press.', 'Lowering too far.', 'Straight, locked elbows.'],
    ['Use lighter weights than for presses.'])
  add('Pec Deck',
    ['Adjust the seat so the handles are at chest height.', 'Sit with your back against the pad and hold the handles (or place forearms on the pads) with a slight elbow bend.'],
    ['Bring the handles together in front of your chest.', 'Squeeze for a second.', 'Return slowly until you feel a stretch.'],
    ['Back on the pad.', 'Fixed elbow bend.', 'Slow return.'],
    ['Seat too low or high.', 'Letting the arms fly back too far.', 'Shrugging the shoulders.'],
    ['Set the start position so the stretch is comfortable for your shoulders.'])
  copy('Machine Chest Fly', 'Pec Deck')
  add('Dips',
    ['Grip parallel bars and jump or step up to straight arms.', 'Shoulders down, away from your ears.'],
    ['Lower yourself by bending your elbows, leaning slightly forward.', 'Go until your upper arms are about parallel with the floor, or a comfortable depth.', 'Push back up to straight arms.'],
    ['Shoulders down and back.', 'Slight forward lean.', 'Controlled depth.'],
    ['Dropping too deep and straining the front of the shoulder.', 'Shrugging up.', 'Swinging.'],
    ['Skip or use an assisted version if you have front-of-shoulder pain.'])
  add('Bench Dips',
    ['Sit on the edge of a bench, hands next to your hips gripping the edge.', 'Slide your hips off the bench with legs bent and feet flat.'],
    ['Lower by bending your elbows until they reach about 90 degrees.', 'Push back up to straight arms.'],
    ['Keep your back close to the bench.', 'Elbows point back.', 'Shoulders down.'],
    ['Going too deep.', 'Elbows flaring out.', 'Shoulders rolling forward.'],
    ['This position stresses the front of the shoulder; keep the range modest and skip it if it hurts.'])
  add('Seated Dip Machine',
    ['Adjust the seat so the handles are just above your hips when you hold them.', 'Sit tall with your back against the pad.'],
    ['Push the handles down until your arms are straight.', 'Return slowly until your elbows are at about 90 degrees.'],
    ['Elbows tucked.', 'Shoulders down.', 'Controlled.'],
    ['Shrugging up.', 'Letting the weight yank the arms up.', 'Leaning forward too much.'],
    ['A safer way to load dips if bodyweight dips bother your shoulders.'])
  add('Assisted Dip',
    ['Set the assistance weight (more weight means more help). Kneel or stand on the platform and grip the handles.'],
    ['Lower yourself by bending your elbows to about 90 degrees.', 'Push back up to straight arms.'],
    ['Shoulders down.', 'Slight forward lean.', 'Controlled.'],
    ['Going too deep.', 'Bouncing off the platform.', 'Shrugging.'],
    ['Reduce assistance gradually as you get stronger.'])

  // ---------- Vertical push / shoulders ----------
  add('Overhead Press',
    ['Set the bar at upper-chest height in a rack. Grip just outside your shoulders.', 'Unrack with the bar resting on the front of your shoulders, elbows slightly in front of the bar. Feet hip width.'],
    ['Brace your trunk and squeeze your glutes.', 'Press the bar straight up, moving your head back slightly to let it pass.', 'Once the bar passes your forehead, push your head through so the bar finishes over your mid-foot.', 'Lower under control to your shoulders.'],
    ['Squeeze glutes and brace so you do not lean back.', 'Bar path is straight up.', 'Head through at the top.'],
    ['Leaning back and overarching the lower back.', 'Pressing the bar out in front.', 'Flaring the elbows wide at the start.'],
    ['Stop for pinching pain in the shoulder.'])
  add('Push Press',
    ['Set up as for an overhead press with the bar on the front of your shoulders.'],
    ['Dip by bending your knees a few inches, keeping your torso upright.', 'Drive hard up through your legs and press the bar overhead in one motion.', 'Lock out overhead, then lower the bar to your shoulders, bending your knees slightly to absorb it.'],
    ['Short, straight dip.', 'Legs start it, arms finish it.', 'Head through at the top.'],
    ['Dipping too deep or tipping forward.', 'Pressing before the legs finish.', 'Overarching the back.'],
    ['Lower heavy weights under control rather than dropping them onto your collarbones.'])
  add('Dumbbell Shoulder Press',
    ['Sit on a bench with back support upright (or stand). Hold dumbbells at shoulder height, palms forward or slightly in.'],
    ['Press the dumbbells up until your arms are straight overhead.', 'Lower under control to about ear or chin height.'],
    ['Ribs down, no arching.', 'Wrists over elbows.', 'Smooth path.'],
    ['Arching the lower back.', 'Lowering only a few inches.', 'Clanging the dumbbells together.'],
    ['A neutral grip (palms in) is often more comfortable for sensitive shoulders.'])
  add('Shoulder Press Machine',
    ['Adjust the seat so the handles start at about shoulder height.', 'Sit with your back against the pad and grip the handles.'],
    ['Press up until your arms are straight but not locked.', 'Lower slowly to the start.'],
    ['Back against the pad.', 'Wrists straight.', 'Controlled.'],
    ['Arching off the pad.', 'Seat too low so the start is too deep.', 'Bouncing.'],
    ['A stable option for building shoulder strength without a spotter.'])
  copy('Plate-Loaded Shoulder Press', 'Shoulder Press Machine')
  add('Smith Machine Shoulder Press',
    ['Set an upright bench under the bar so it lowers just in front of your face. Set the stops at about chin height.', 'Grip just outside your shoulders.'],
    ['Unhook the bar and press it up to straight arms.', 'Lower under control to chin level.'],
    ['Back against the pad.', 'Ribs down.', 'Controlled.'],
    ['Bench in the wrong spot.', 'Lowering behind the neck.', 'Arching.'],
    ['Never press behind the neck.'])
  add('Landmine Press',
    ['Wedge one end of a barbell in a landmine holder or corner. Hold the other end at shoulder height with one hand.', 'Stand in a split or square stance.'],
    ['Brace and press the bar up and forward until your arm is straight.', 'Lower under control to your shoulder. Finish all reps, then switch sides.'],
    ['Press up and forward along the arc.', 'Ribs down.', 'Shoulder blade moves freely.'],
    ['Leaning back.', 'Twisting the torso.', 'Shrugging.'],
    ['The angled path is often comfortable for people who cannot press straight overhead.'])
  add('Lateral Raise',
    ['Stand holding dumbbells at your sides, palms facing in, elbows slightly bent.'],
    ['Raise your arms out to the sides until they reach about shoulder height.', 'Pause briefly.', 'Lower slowly.'],
    ['Lead with the elbows.', 'Slight forward lean is fine.', 'Stop at shoulder height.'],
    ['Swinging the weights up.', 'Shrugging the shoulders.', 'Going too heavy.'],
    ['Use light weights; this muscle is small.'])
  add('Cable Lateral Raise',
    ['Set a single handle on a low pulley. Stand side-on and grab it with the far hand.'],
    ['Raise your arm out to the side to about shoulder height.', 'Lower slowly. Finish all reps, then switch sides.'],
    ['Lead with the elbow.', 'Torso still.', 'Slow lowering.'],
    ['Leaning away to cheat.', 'Shrugging.', 'Swinging.'],
    ['The cable keeps tension at the bottom, so light weight goes a long way.'])
  add('Lateral Raise Machine',
    ['Adjust the seat so your shoulders line up with the machine pivot. Place your arms against the pads.'],
    ['Raise your arms out to the sides to about shoulder height.', 'Lower slowly.'],
    ['Lead with the elbows.', 'Shoulders down.', 'Controlled.'],
    ['Seat set wrong.', 'Shrugging.', 'Bouncing.'],
    ['Light to moderate weight with strict form.'])
  add('Face Pull',
    ['Set a rope on a cable at upper-chest to face height. Grip the rope with thumbs pointing back toward you.', 'Step back until the weight lifts.'],
    ['Pull the rope toward your face, separating your hands.', 'Finish with your hands beside your ears and elbows high.', 'Return slowly.'],
    ['Pull apart and back.', 'Elbows high.', 'Squeeze the upper back.'],
    ['Leaning back to use body weight.', 'Pulling to the chest with low elbows.', 'Too heavy.'],
    ['A great shoulder-health exercise; keep it light and smooth.'])
  add('Rear Delt Machine',
    ['Sit facing the pad with your chest against it. Set the handles so your arms are straight in front of you at shoulder height.'],
    ['Pull the handles out and back in a wide arc until your arms are in line with your body.', 'Squeeze the backs of your shoulders.', 'Return slowly.'],
    ['Chest stays on the pad.', 'Slight elbow bend.', 'Arms move in a wide arc.'],
    ['Shrugging.', 'Bending the elbows to row.', 'Swinging.'],
    ['Light weight and full range work best.'])
  copy('Reverse Pec Deck', 'Rear Delt Machine')
  add('Cable Rear Delt Fly',
    ['Set two pulleys at shoulder height. Cross the cables: left hand takes the right cable and right hand the left.', 'Stand in the middle with arms crossed in front.'],
    ['Pull your arms out and back in a wide arc until they are in line with your shoulders.', 'Return slowly.'],
    ['Soft elbows.', 'Shoulders down.', 'Move from the shoulders.'],
    ['Shrugging.', 'Leaning back.', 'Too much weight.'],
    ['Keep it light and controlled.'])

  // ---------- Pulls ----------
  add('Barbell Row',
    ['Hold a barbell with an overhand grip just outside your knees.', 'Hinge forward to about 45 degrees or lower with a flat back and soft knees.'],
    ['Brace and pull the bar to your lower ribs or upper stomach.', 'Squeeze your shoulder blades together.', 'Lower under control to straight arms.'],
    ['Flat back, fixed torso angle.', 'Lead with the elbows.', 'Squeeze the shoulder blades.'],
    ['Standing up more each rep.', 'Jerking the weight with the hips.', 'Rounding the back.'],
    ['If your lower back fatigues first, use a chest-supported row instead.'])
  add('Smith Machine Bent-Over Row',
    ['Set the bar at knee height. Grip just outside your knees and hinge forward with a flat back.'],
    ['Unhook and pull the bar to your lower ribs.', 'Lower to straight arms.'],
    ['Flat back.', 'Elbows back.', 'Fixed torso angle.'],
    ['Standing up as you pull.', 'Rounding.', 'Jerking.'],
    ['Same rules as a barbell row.'])
  add('Seated Cable Row',
    ['Sit at the cable row with your feet on the platform and knees slightly bent.', 'Grab the handle with arms straight and sit tall.'],
    ['Pull the handle to your stomach, driving your elbows back.', 'Squeeze your shoulder blades together.', 'Return slowly, letting your shoulder blades move forward.'],
    ['Sit tall.', 'Elbows close to your sides.', 'Torso stays mostly still.'],
    ['Rocking back and forth.', 'Rounding the back on the return.', 'Shrugging.'],
    ['Keep the torso still so your back muscles do the work.'])
  add('Single-Arm Cable Row',
    ['Set a single handle at chest height (seated) or waist height (standing). Grab it with one hand.'],
    ['Pull the handle to your side, elbow close to your body.', 'Return slowly. Finish all reps, then switch sides.'],
    ['Elbow back toward the hip.', 'Minimal twisting.', 'Full stretch forward.'],
    ['Twisting the torso.', 'Shrugging.', 'Short range.'],
    ['Good for evening out side-to-side strength.'])
  add('Seated Row Machine',
    ['Adjust the seat so the handles are at chest height, chest against the pad.', 'Grab the handles with arms straight.'],
    ['Pull the handles back, driving your elbows behind you.', 'Squeeze your shoulder blades together.', 'Return slowly.'],
    ['Chest stays on the pad.', 'Elbows back.', 'Squeeze and pause.'],
    ['Leaning off the pad.', 'Shrugging.', 'Letting the weight yank you forward.'],
    ['Easy on the lower back, since the pad supports you.'])
  copy('Wide-Grip Seated Row Machine', 'Seated Row Machine', { cues: ['Chest on the pad.', 'Elbows flare out to about 45 to 70 degrees.', 'Squeeze the upper back.'] })
  copy('Close-Grip Seated Row Machine', 'Seated Row Machine', { cues: ['Chest on the pad.', 'Elbows tight to your sides.', 'Squeeze the shoulder blades.'] })
  copy('Low Row Machine', 'Seated Row Machine', { steps: ['Pull the handles back and slightly down toward your hips.', 'Squeeze your shoulder blades together.', 'Return slowly.'] })
  copy('Plate-Loaded Low Row', 'Low Row Machine')
  add('High Row Machine',
    ['Adjust the seat so the handles are above you and you can just reach them with straight arms. Pad snug on your thighs.'],
    ['Pull the handles down and back toward your upper chest.', 'Squeeze your shoulder blades down and together.', 'Return slowly.'],
    ['Chest up.', 'Elbows drive down and back.', 'Controlled.'],
    ['Shrugging.', 'Leaning way back.', 'Jerking.'],
    ['A comfortable middle ground between a pulldown and a row.'])
  add('Single-Arm Dumbbell Row',
    ['Place one knee and the same-side hand on a flat bench. Other foot on the floor.', 'Hold a dumbbell in the free hand, arm straight, back flat.'],
    ['Pull the dumbbell toward your hip, elbow close to your body.', 'Squeeze at the top.', 'Lower slowly to a full stretch. Finish all reps, then switch sides.'],
    ['Flat back.', 'Pull toward the hip.', 'Minimal twisting.'],
    ['Twisting the torso to lift.', 'Pulling to the chest with a flared elbow.', 'Rounding the back.'],
    ['Supporting yourself on the bench protects your lower back.'])
  add('Chest-Supported Row',
    ['Set an incline bench to about 30 to 45 degrees. Lie face down with your chest on the pad, holding dumbbells with straight arms.'],
    ['Row the dumbbells up toward your lower ribs.', 'Squeeze your shoulder blades.', 'Lower slowly.'],
    ['Chest stays on the pad.', 'Elbows back.', 'Pause at the top.'],
    ['Lifting the chest off the pad.', 'Shrugging.', 'Short range.'],
    ['Great when your lower back needs a break.'])
  add('T-Bar Row',
    ['Straddle the bar with feet about shoulder width. Hinge forward with a flat back and grab the handle.'],
    ['Pull the handle to your chest, driving elbows back.', 'Lower to straight arms.'],
    ['Flat back.', 'Fixed torso angle.', 'Squeeze the back.'],
    ['Standing up as you pull.', 'Rounding.', 'Jerking the weight.'],
    ['Use the chest-supported version if your lower back tires.'])
  add('Chest-Supported T-Bar Row',
    ['Lie face down on the pad with your chest supported. Grab the handles with straight arms.'],
    ['Row the handles toward your chest.', 'Squeeze your shoulder blades.', 'Lower slowly.'],
    ['Chest on the pad.', 'Elbows back.', 'Full stretch at the bottom.'],
    ['Lifting off the pad.', 'Shrugging.', 'Bouncing.'],
    ['A back-friendly heavy row.'])
  add('Pull-Up',
    ['Grip the bar overhand, a little wider than shoulder width. Hang with straight arms.'],
    ['Pull your shoulder blades down, then pull yourself up until your chin passes the bar.', 'Lower under control to a full hang.'],
    ['Chest to the bar.', 'Elbows drive down to your sides.', 'No swinging.'],
    ['Kicking or swinging.', 'Half reps.', 'Shrugging at the top.'],
    ['Use bands or an assisted machine until you can do several clean reps.'])
  add('Chin-Up',
    ['Grip the bar underhand at shoulder width. Hang with straight arms.'],
    ['Pull yourself up until your chin passes the bar.', 'Lower under control to a full hang.'],
    ['Chest up.', 'Elbows down and in.', 'Controlled.'],
    ['Kipping or swinging to get up.', 'Partial range.', 'Craning the neck to reach the bar.'],
    ['Stop if you feel elbow pain; a neutral grip may feel better.'])
  add('Assisted Pull-Up',
    ['Set the assistance weight (more weight means more help). Kneel or stand on the platform and grip the handles overhand.'],
    ['Pull yourself up until your chin passes the handles.', 'Lower under control.'],
    ['Shoulders down first.', 'Elbows to your sides.', 'Full range.'],
    ['Bouncing off the platform.', 'Half reps.', 'Shrugging.'],
    ['Reduce assistance gradually.'])
  add('Lat Pulldown',
    ['Adjust the knee pad so your thighs are snug. Grip the bar a little wider than shoulder width.', 'Sit tall with a slight backward lean.'],
    ['Pull the bar to your upper chest, driving your elbows down.', 'Squeeze your lats.', 'Return slowly to straight arms.'],
    ['Chest up.', 'Elbows down to your sides.', 'Full stretch at the top.'],
    ['Leaning way back.', 'Pulling behind the neck.', 'Letting the weight yank your arms up.'],
    ['Never pull behind the neck.'])
  copy('Wide-Grip Lat Pulldown', 'Lat Pulldown')
  copy('Close-Grip Lat Pulldown', 'Lat Pulldown', { setup: ['Attach a close-grip handle. Adjust the knee pad and sit tall.'] })
  copy('Reverse-Grip Lat Pulldown', 'Lat Pulldown', { setup: ['Grip the bar underhand at about shoulder width. Adjust the knee pad and sit tall.'] })
  copy('Neutral-Grip Lat Pulldown', 'Lat Pulldown', { setup: ['Attach a neutral-grip (palms facing) handle. Adjust the knee pad and sit tall.'] })
  add('Straight-Arm Pulldown',
    ['Attach a straight bar or rope to a high cable. Stand facing it, hinge slightly forward, arms straight out in front.'],
    ['Keeping your arms nearly straight, pull the bar down in an arc to your thighs.', 'Squeeze your lats.', 'Return slowly.'],
    ['Arms stay long.', 'Move from the shoulders.', 'Ribs down.'],
    ['Bending the elbows so it becomes a press-down.', 'Leaning into it.', 'Shrugging.'],
    ['Keep the weight moderate.'])
  copy('Cable Pullover', 'Straight-Arm Pulldown')
  add('Machine Pullover',
    ['Adjust the seat so your shoulders line up with the machine pivot. Place your elbows on the pads with arms overhead.'],
    ['Push the pads down and forward in an arc until your arms reach your sides.', 'Return slowly overhead.'],
    ['Lead with the elbows.', 'Back against the pad.', 'Controlled stretch.'],
    ['Arching the back at the top.', 'Too much range for your shoulders.', 'Jerking.'],
    ['Stop the overhead stretch where your shoulders feel comfortable.'])

  // ---------- Olympic lifts ----------
  const OLY_SAFETY = ['These are technical lifts. Learn them from a qualified coach with a PVC pipe or empty bar first.', 'Use bumper plates and a clear platform so you can safely drop a missed lift.'];
  add('Power Clean',
    ['Stand with the bar over your mid-foot, feet hip width. Grip just outside your legs.', 'Set your back flat, chest up, shoulders slightly in front of the bar.'],
    ['Lift the bar off the floor with your legs, keeping your back angle the same.', 'As the bar passes mid-thigh, jump explosively: extend hips, knees, and ankles and shrug.', 'Pull yourself under the bar and catch it on the front of your shoulders in a quarter squat, elbows high.', 'Stand up, then lower the bar to your thighs and the floor.'],
    ['Bar stays close.', 'Patient off the floor, explosive at the hips.', 'Fast elbows.'],
    ['Pulling early with the arms.', 'Bar swinging away from the body.', 'Catching with low elbows.'],
    OLY_SAFETY)
  add('Hang Clean',
    ['Stand tall holding the bar at your thighs with a clean grip just outside your legs.'],
    ['Hinge so the bar slides to just above your knees.', 'Jump explosively, extending hips and knees, and shrug.', 'Pull under and catch the bar on your shoulders with elbows high.', 'Stand up.'],
    ['Hinge, then jump.', 'Bar close.', 'Fast elbows.'],
    ['Reverse curling the bar.', 'Swinging the bar out.', 'Catching on the toes.'],
    OLY_SAFETY)
  add('Clean and Jerk',
    ['Set up as for a clean: bar over mid-foot, flat back, grip just outside the legs.'],
    ['Clean the bar to your shoulders and stand up.', 'Dip a few inches with a vertical torso.', 'Drive the bar overhead and split your feet (or push under), locking your arms.', 'Recover your feet together, then lower the bar safely.'],
    ['Stay over the mid-foot.', 'Straight dip and drive.', 'Punch under the bar.'],
    ['Pressing out the jerk slowly.', 'Dipping forward.', 'Short, unstable split.'],
    OLY_SAFETY)
  add('Snatch',
    ['Take a wide grip so the bar sits in your hip crease when standing. Bar over mid-foot, flat back, chest up.'],
    ['Lift the bar off the floor with your legs.', 'Jump explosively as the bar reaches your hips.', 'Pull yourself under, catching the bar overhead with locked arms in a squat.', 'Stand up with the bar overhead, then lower safely.'],
    ['Bar close to the body.', 'Fast turnover.', 'Lock the arms and push up on the bar.'],
    ['Pulling early with the arms.', 'Bar looping out.', 'Soft elbows overhead.'],
    OLY_SAFETY.concat(['Needs good overhead and ankle mobility.']))
  add('Push Jerk',
    ['Rest the bar on the front of your shoulders with a clean grip, feet hip width.'],
    ['Dip a few inches with a vertical torso.', 'Drive up hard and push yourself down under the bar, catching it with locked arms in a quarter squat.', 'Stand up with the bar overhead.'],
    ['Straight dip.', 'Drive with the legs.', 'Lock out fast.'],
    ['Dipping forward.', 'Pressing out the lockout.', 'Catching too deep.'],
    OLY_SAFETY)

  // ---------- Conditioning, carries, plyometrics ----------
  const PLYO_SAFETY = ['Do jumps when you are fresh, early in the session. Quality over quantity.', 'Land softly, knees over toes. Skip jumps when you have knee, ankle, or back pain.'];
  add('Box Jump',
    ['Stand about a foot from a sturdy box, feet hip width. Pick a height you can land on easily.'],
    ['Swing your arms back and drop into a quarter squat.', 'Jump up and forward, swinging your arms.', 'Land softly on the box with your whole foot, knees bent.', 'Stand tall, then step down (do not jump down).'],
    ['Land quiet.', 'Knees over toes on landing.', 'Step down.'],
    ['Box too high so you land in a deep squat.', 'Knees caving on landing.', 'Jumping down for reps.'],
    PLYO_SAFETY)
  add('Depth Jump',
    ['Stand on a low box (about 12 to 18 inches to start).'],
    ['Step off (do not jump off) the box.', 'Land on both feet and immediately jump as high as you can.', 'Land softly.'],
    ['Minimal ground time.', 'Land and rebound fast.', 'Knees over toes.'],
    ['Box too high.', 'Sinking into a deep squat on landing.', 'Knees caving.'],
    ['An advanced exercise. Build a base with box jumps and broad jumps first. Low volume only.'].concat(PLYO_SAFETY))
  add('Broad Jump',
    ['Stand with feet hip width behind a line.'],
    ['Swing your arms back and hinge.', 'Jump forward as far as you can, swinging your arms forward.', 'Land softly on both feet and hold the landing.'],
    ['Big arm swing.', 'Stick the landing.', 'Knees over toes.'],
    ['Landing stiff-legged.', 'Knees caving.', 'Falling forward.'],
    PLYO_SAFETY)
  add('Medicine Ball Slam',
    ['Stand with feet shoulder width holding a slam ball (non-bouncing) at your chest.'],
    ['Lift the ball overhead, rising onto your toes.', 'Slam it down in front of you as hard as you can, hinging at the hips.', 'Pick it up with a flat back and repeat.'],
    ['Full body reach.', 'Hinge to slam.', 'Flat back on the pickup.'],
    ['Using a bouncy ball that flies back at your face.', 'Rounding to pick it up.', 'Arms only.'],
    ['Use a dead (non-bouncing) slam ball.'])
  add('Wall Ball',
    ['Stand facing a wall about an arm\'s length away, holding a medicine ball at your chest. Pick a target about 9 to 10 feet up.'],
    ['Squat down with the ball at your chest.', 'Drive up and throw the ball to the target in one motion.', 'Catch it and go straight into the next squat.'],
    ['Full squat.', 'Legs power the throw.', 'Catch high and absorb.'],
    ['Partial squats.', 'Throwing with arms only.', 'Standing too far from the wall.'],
    ['Pick a ball weight you can throw smoothly for the whole set.'])
  add('Sled Push',
    ['Load the sled and grab the high or low handles with arms extended. Lean forward at about 45 degrees.'],
    ['Drive the sled forward with short, powerful steps.', 'Keep your back flat and push through the balls of your feet.'],
    ['Body forms a straight line.', 'Drive the knees.', 'Short steps.'],
    ['Hips too high or back rounding.', 'Long, slow strides.', 'Overloading the sled.'],
    ['Make sure the path is clear.'])
  add('Sled Drag',
    ['Attach a harness or straps to the sled. Face away (forward drag) or toward it (backward drag).'],
    ['Walk with steady steps, keeping tension on the strap.', 'For backward drags, sit slightly back and push through your heels.'],
    ['Steady steps.', 'Upright torso.', 'Tension on the strap.'],
    ['Jerking the sled.', 'Leaning too far.', 'Rounding the back.'],
    ['Backward drags are a gentle way to build knee strength.'])
  add('Battle Ropes',
    ['Hold one rope end in each hand. Stand with feet shoulder width, knees bent in an athletic stance.'],
    ['Move your arms quickly to make waves (alternating or together) for the set time.', 'Keep your trunk braced and hips steady.'],
    ['Athletic stance.', 'Arms drive the waves.', 'Steady breathing.'],
    ['Standing up straight with locked knees.', 'Rounding the back.', 'Waves dying out.'],
    ['Best done in timed intervals.'])
  copy('Battle Rope Waves', 'Battle Ropes')
  copy('Battle Rope Slams', 'Battle Ropes', { steps: ['Raise both ropes overhead together.', 'Slam them down hard, hinging slightly at the hips.', 'Repeat for the set time.'] })
  add('Farmer Carry',
    ['Deadlift a heavy dumbbell or kettlebell in each hand to standing (or use farmer handles).'],
    ['Walk with short, controlled steps for the set distance or time.', 'Set the weights down by squatting with a flat back.'],
    ['Tall posture, shoulders down.', 'Brace the trunk.', 'Grip hard.'],
    ['Leaning or shrugging.', 'Rushing steps.', 'Rounding to pick up or set down.'],
    ['Clear the path.'])
  add('Suitcase Carry',
    ['Deadlift a dumbbell or kettlebell in one hand to standing.'],
    ['Walk tall for the set distance, resisting the pull to lean.', 'Set it down, switch hands, and repeat.'],
    ['Stand perfectly upright.', 'Brace the side opposite the weight.', 'Shoulders level.'],
    ['Leaning toward or away from the weight.', 'Shrugging.', 'Rushing.'],
    ['Great core work with low back stress.'])
  add('Overhead Carry',
    ['Press a dumbbell or kettlebell overhead (one or both arms), arm locked.'],
    ['Walk with short steps for the set distance.', 'Lower the weight under control.'],
    ['Biceps by the ear.', 'Ribs down.', 'Arm locked.'],
    ['Arching the lower back.', 'Arm drifting forward.', 'Weight too heavy.'],
    ['Needs good overhead shoulder mobility. Skip if overhead positions hurt.'])
  add('Yoke Walk',
    ['Set the yoke crossbar at upper-back height. Step under and position it like a back squat. Grip the uprights.'],
    ['Brace and stand up to lift the yoke.', 'Walk with short, quick steps.', 'Set it down under control.'],
    ['Big brace.', 'Short steps.', 'Eyes forward.'],
    ['Long strides that let the yoke swing.', 'Losing the brace.', 'Too heavy too soon.'],
    ['An advanced strongman lift. Clear the path and have spotters.'])
  add('Turkish Get-Up',
    ['Lie on your back with a kettlebell pressed up in your right hand, right knee bent and foot flat. Left arm and leg out at 45 degrees.'],
    ['Roll onto your left elbow, then your left hand.', 'Lift your hips into a bridge and sweep your left leg back into a kneeling position.', 'Stand up from the lunge, eyes on the bell.', 'Reverse each step to return to the floor. Switch sides.'],
    ['Eyes on the bell.', 'Arm locked straight.', 'Slow, one step at a time.'],
    ['Rushing.', 'Bent elbow on the bell arm.', 'Losing sight of the bell.'],
    ['Learn it with a shoe balanced on your fist before using a kettlebell.'])
  add('Jump Rope',
    ['Adjust the rope so the handles reach your armpits when you stand on its middle.'],
    ['Turn the rope with your wrists.', 'Jump just high enough to clear it, landing softly on the balls of your feet.'],
    ['Small, quick jumps.', 'Elbows close to your sides.', 'Light feet.'],
    ['Jumping too high.', 'Turning with the whole arm.', 'Landing on the heels.'],
    ['Build up slowly to avoid calf and shin soreness.'])
  copy('Double Unders', 'Jump Rope', { steps: ['Jump a little higher than usual.', 'Spin the rope fast with your wrists so it passes under your feet twice per jump.', 'Land softly and repeat.'], safety: ['Master steady single jumps first. Build up slowly to protect your calves and shins.'] })
  add('Assault Bike',
    ['Adjust the seat so your knee is slightly bent at the bottom of the pedal stroke. Grip the handles.'],
    ['Push and pull the handles while you pedal.', 'Work at the set pace or interval.'],
    ['Arms and legs together.', 'Tall posture.', 'Breathe.'],
    ['Seat too low.', 'Starting too hard and fading.', 'Hunching over.'],
    ['Air bikes are very hard at high effort. Build up interval length gradually.'])
  add('Rowing Machine',
    ['Strap your feet in so the strap crosses the widest part of your foot. Set the damper around 3 to 5.'],
    ['Push with your legs first.', 'Then swing your torso back slightly.', 'Then pull the handle to your lower ribs.', 'Return in reverse order: arms, body, then legs.'],
    ['Legs, body, arms; then arms, body, legs.', 'Most power comes from the legs.', 'Tall, braced back.'],
    ['Pulling with the arms first.', 'Rounding the back.', 'Damper set to the max.'],
    ['Learn the sequence at an easy pace first.'])
  add('SkiErg',
    ['Stand facing the machine, feet hip width. Grab the handles with arms up.'],
    ['Pull the handles down while hinging at the hips and bending your knees slightly.', 'Finish with hands by your thighs.', 'Rise back up and reach high.'],
    ['Hinge and crunch together.', 'Arms stay long at the start.', 'Rhythm.'],
    ['Arms only.', 'Squatting deep.', 'Rounding the back.'],
    ['Keep the hinge smooth to protect the lower back.'])
  add('Burpee',
    ['Stand with feet hip width.'],
    ['Squat down and place your hands on the floor.', 'Jump or step your feet back into a plank.', 'Optional: do a push-up.', 'Jump or step your feet back to your hands, then stand or jump up.'],
    ['Solid plank, no sagging.', 'Steady rhythm.', 'Land softly.'],
    ['Hips sagging in the plank.', 'Landing stiff-legged.', 'Rushing and losing form.'],
    ['Step instead of jumping to make it easier.'])
  add('Mountain Climbers',
    ['Start in a high plank with hands under shoulders.'],
    ['Drive one knee toward your chest.', 'Switch legs quickly, like running in place.'],
    ['Hips stay level.', 'Shoulders over hands.', 'Quick feet.'],
    ['Hips piking up.', 'Bouncing the hips.', 'Hands drifting forward.'],
    ['Slow it down to make it a core exercise.'])

  // ---------- Core ----------
  add('Plank',
    ['Rest on your forearms with elbows under your shoulders. Step your feet back so your body is a straight line.'],
    ['Brace your stomach and squeeze your glutes.', 'Hold the position for the set time, breathing steadily.'],
    ['Straight line from head to heels.', 'Ribs down, glutes tight.', 'Breathe.'],
    ['Hips sagging.', 'Hips piked high.', 'Holding your breath.'],
    ['Stop the set when your form breaks, not when the timer ends.'])
  add('Dead Bug',
    ['Lie on your back with arms straight up and knees bent at 90 degrees over your hips.', 'Press your lower back gently into the floor.'],
    ['Slowly lower one arm overhead and the opposite leg toward the floor.', 'Return to the start and switch sides.'],
    ['Lower back stays down.', 'Move slowly.', 'Breathe out as you reach.'],
    ['Back arching off the floor.', 'Moving fast.', 'Same-side arm and leg.'],
    ['Shorten the reach if your back lifts.'])
  add('Pallof Press',
    ['Set a cable or band at chest height. Stand side-on to it, holding the handle at your chest with both hands.', 'Step away until there is tension.'],
    ['Press the handle straight out in front of your chest.', 'Hold for a second or two without letting your body rotate.', 'Bring it back to your chest. Finish all reps, then switch sides.'],
    ['Resist the twist.', 'Hips and shoulders square.', 'Ribs down.'],
    ['Rotating toward the anchor.', 'Leaning away.', 'Shrugging.'],
    ['A low-stress core exercise.'])
  add('Hanging Leg Raise',
    ['Hang from a pull-up bar with an overhand grip, shoulders engaged.'],
    ['Curl your pelvis up and raise your legs (bent or straight) toward your chest.', 'Lower slowly without swinging.'],
    ['Curl the pelvis, not just lift the legs.', 'No swinging.', 'Slow lowering.'],
    ['Swinging for momentum.', 'Only lifting from the hips without curling the spine.', 'Dropping the legs.'],
    ['Start with bent knees.'])
  add("Captain's Chair Knee Raise",
    ['Stand on the steps of the captain\'s chair, back against the pad, forearms on the arm rests. Step off to hang.'],
    ['Raise your knees toward your chest while curling your pelvis up.', 'Lower slowly.'],
    ['Back stays on the pad.', 'Curl the pelvis.', 'Controlled.'],
    ['Swinging the legs.', 'Arching off the pad.', 'Dropping fast.'],
    ['Keep shoulders down, away from your ears.'])
  add('Ab Wheel Rollout',
    ['Kneel on a pad holding the ab wheel under your shoulders.'],
    ['Brace and roll the wheel forward, keeping a straight line from knees to head.', 'Go only as far as you can without your lower back sagging.', 'Pull the wheel back using your abs.'],
    ['Ribs down, glutes tight.', 'Hips extend with the torso.', 'Stop before your back sags.'],
    ['Lower back sagging.', 'Hips staying back.', 'Rolling too far.'],
    ['Advanced. Start with short rollouts or toward a wall.'])
  add('Cable Crunch',
    ['Attach a rope to a high cable. Kneel facing the stack and hold the rope beside your head.'],
    ['Crunch down by curling your ribs toward your pelvis.', 'Pause, then return slowly.'],
    ['Curl the spine.', 'Hips stay still.', 'Slow return.'],
    ['Pulling with the arms.', 'Sitting back onto the heels.', 'Too heavy.'],
    ['Keep the hips fixed so the abs do the work.'])
  add('Ab Crunch Machine',
    ['Adjust the seat so the pads sit on your chest or the handles are near your shoulders.'],
    ['Crunch forward by curling your ribs toward your hips.', 'Return slowly.'],
    ['Curl the spine.', 'Exhale as you crunch.', 'Controlled.'],
    ['Pulling with the arms.', 'Bouncing.', 'Too heavy.'],
    ['Moderate weight, full range.'])
  add('Cable Woodchop',
    ['Set a cable high (or low). Stand side-on with feet wider than shoulder width and grab the handle with both hands.'],
    ['Pull the handle diagonally across your body, rotating through your hips and upper back.', 'Return slowly. Finish all reps, then switch sides.'],
    ['Pivot the back foot.', 'Arms stay fairly straight.', 'Rotate with control.'],
    ['Twisting only from the lower back.', 'Bending the arms.', 'Jerking.'],
    ['Keep it smooth; this is not a max-effort lift.'])
  add('Rotary Torso Machine',
    ['Sit with your feet or knees locked in and chest against the pad. Set the start angle to a comfortable range.'],
    ['Rotate your torso against the resistance.', 'Return slowly. Finish all reps, then switch sides.'],
    ['Small, controlled range.', 'Sit tall.', 'Slow return.'],
    ['Range too big.', 'Jerking.', 'Too heavy.'],
    ['Skip it if you have disc-related back pain; loaded twisting can aggravate it.'])

  // ---------- Arms ----------
  add('Barbell Curl',
    ['Stand holding a barbell with an underhand grip at shoulder width, arms straight.'],
    ['Curl the bar up by bending your elbows, keeping them by your sides.', 'Squeeze at the top.', 'Lower slowly to straight arms.'],
    ['Elbows pinned.', 'No swinging.', 'Full range.'],
    ['Swinging the hips.', 'Elbows drifting forward.', 'Half reps.'],
    ['An EZ bar can be easier on the wrists.'])
  add('Dumbbell Curl',
    ['Stand holding dumbbells at your sides, palms facing forward.'],
    ['Curl the dumbbells up, keeping elbows at your sides.', 'Squeeze at the top.', 'Lower slowly.'],
    ['Elbows pinned.', 'Wrists straight.', 'Slow lowering.'],
    ['Swinging.', 'Elbows drifting forward.', 'Dropping the weight.'],
    ['Alternate arms or curl both together.'])
  add('Cable Bicep Curl',
    ['Attach a straight bar to a low cable. Stand facing it with an underhand grip.'],
    ['Curl the bar up, elbows by your sides.', 'Lower slowly.'],
    ['Elbows pinned.', 'Stand tall.', 'Controlled.'],
    ['Leaning back.', 'Swinging.', 'Elbows forward.'],
    ['Cables keep tension through the whole range.'])
  add('Rope Hammer Curl',
    ['Attach a rope to a low cable. Hold the ends with palms facing each other.'],
    ['Curl the rope up, elbows by your sides.', 'Lower slowly.'],
    ['Palms face in.', 'Elbows pinned.', 'Controlled.'],
    ['Swinging.', 'Elbows drifting.', 'Partial range.'],
    ['Works the forearm and brachialis as well as the biceps.'])
  add('Preacher Curl Machine',
    ['Adjust the seat so your armpits rest at the top of the pad and the backs of your upper arms sit flat on it.'],
    ['Curl the handles up.', 'Lower slowly until your arms are almost straight.'],
    ['Upper arms stay on the pad.', 'Slow lowering.', 'Do not fully lock out under load.'],
    ['Lifting off the pad.', 'Dropping into the bottom.', 'Too heavy.'],
    ['The stretched bottom position strains the elbow if you drop into it; control it.'])
  copy('Bicep Curl Machine', 'Preacher Curl Machine')
  add('Tricep Pushdown',
    ['Attach a bar to a high cable. Stand facing it, grip overhand, elbows at your sides.'],
    ['Push the bar down until your arms are straight.', 'Return slowly until your forearms are about parallel to the floor.'],
    ['Elbows pinned.', 'Only the forearms move.', 'Stand tall.'],
    ['Elbows flaring or drifting forward.', 'Leaning over the bar.', 'Shrugging.'],
    ['Keep the shoulders still.'])
  copy('Rope Tricep Pushdown', 'Tricep Pushdown', { setup: ['Attach a rope to a high cable. Hold the ends with palms facing in, elbows at your sides.'], steps: ['Push the rope down and spread the ends apart at the bottom.', 'Return slowly.'] })
  copy('Reverse-Grip Tricep Pushdown', 'Tricep Pushdown', { setup: ['Attach a straight bar to a high cable. Grip underhand (palms up), elbows at your sides.'] })
  add('Overhead Cable Tricep Extension',
    ['Attach a rope to a cable at about head height or low. Face away and hold the rope behind your head with elbows pointing up.', 'Stagger your stance.'],
    ['Straighten your elbows to push the rope forward and up.', 'Return slowly to a deep stretch.'],
    ['Elbows stay pointed forward.', 'Ribs down.', 'Full stretch.'],
    ['Elbows flaring wide.', 'Arching the back.', 'Too heavy.'],
    ['Skip or lighten if overhead positions bother your shoulders.'])
  add('Skull Crusher',
    ['Lie on a flat bench holding an EZ bar or dumbbells over your chest with straight arms.'],
    ['Bend your elbows to lower the weight toward your forehead or just behind your head.', 'Straighten your elbows to press back up.'],
    ['Upper arms stay still, angled slightly back.', 'Elbows point to the ceiling.', 'Slow lowering.'],
    ['Elbows flaring out.', 'Turning it into a press.', 'Lowering fast toward your face.'],
    ['Use a weight you fully control. Stop for elbow pain.'])
  add('Tricep Extension Machine',
    ['Adjust the seat so your elbows line up with the machine pivot. Rest your upper arms on the pad.'],
    ['Straighten your elbows to push the handles down.', 'Return slowly.'],
    ['Elbows on the pad.', 'Only the forearms move.', 'Controlled.'],
    ['Lifting the elbows.', 'Bouncing.', 'Leaning in.'],
    ['Moderate weight, full range.'])

  // Older names and common spellings point to the same card.
  const ALIASES = { deadlift: 'Conventional Deadlift', squat: 'Back Squat', 'barbell squat': 'Back Squat', 'military press': 'Overhead Press', 'pullup': 'Pull-Up', 'pushup': 'Push-Up', 'pull up': 'Pull-Up', 'push up': 'Push-Up', 'chin up': 'Chin-Up', 'rdl': 'Romanian Deadlift' };
  const BY_KEY = new Map(Object.keys(G).map((n) => [n.toLowerCase(), n]));
  function key(name) { return String(name || '').trim().toLowerCase(); }
  function lookup(name) {
    const k = key(name);
    const n = BY_KEY.get(k) || (ALIASES[k] && BY_KEY.get(ALIASES[k].toLowerCase()));
    return n ? { name: n, ...G[n] } : null;
  }
  function names() { return Object.keys(G); }

  // Pictures and equipment, filled in by client/lib/exerciseMedia.js (generated).
  let IMAGES = {};
  let META = {};
  function setMedia(images, meta) { IMAGES = images || {}; META = meta || {}; }
  function canonical(name) { const hit = lookup(name); return hit ? hit.name : String(name || ''); }
  function imagesFor(name) {
    const m = IMAGES[canonical(name)];
    if (!m) return null;
    const count = m[2] || 2;
    const src = [];
    for (let i = 0; i < count; i++) src.push(`/img/exercises/${m[0]}-${i}.webp`);
    return { src, match: m[1], sourceId: m[0], credit: m[3] || '', illustration: m[1] === 'illustration' };
  }
  function metaFor(name) {
    const m = META[canonical(name)];
    return m ? { equipment: m[0], muscles: m[1], pattern: m[2], category: m[3] } : null;
  }

  return { lookup, names, imagesFor, metaFor, setMedia, ALIASES };
});
