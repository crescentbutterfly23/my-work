/* The seven courses: first drafts for Natalie to review. Every lesson starts as a draft, and clients can't see a draft.
   Editing or approving a lesson in the Studio saves a copy in D1 that wins over the text here.
   Text format: blank line = new paragraph, "- " = list item, "## " = small heading. The ideas follow docs/script-frameworks.md.
   change = the "test one thing" option this lesson teaches (calendar/academy-core.js). */
const L = (id, mins, change, title, body, practice) => ({ id, mins, change, title: { en: title[0], es: title[1] }, body: { en: body[0].trim(), es: body[1].trim() }, practice: { en: practice[0], es: practice[1] } });

export const COURSES = [
  { id: 'hooks', title: { en: 'Hooks & openings', es: 'Ganchos y aperturas' }, about: { en: 'Win the first 3 seconds.', es: 'Gana los primeros 3 segundos.' }, lessons: [
    L('hooks-1', 3, 'opening', ['What the first 3 seconds have to do', 'Lo que tienen que lograr los primeros 3 segundos'], [`
People decide very quickly whether a video is for them. Your opening has one job: help the right person recognise themselves.

That is a different job from impressing everyone. "Your candles tunnel after two burns?" will lose people who don't buy candles. That's fine. The people who do buy them just stopped scrolling.

## A good opening has two parts
- A cue: a word, object or situation your customer already knows.
- Recognition: the feeling of "that's me".

## Check yours
- Can someone tell who it's for with the sound off?
- Does the picture show the subject, or only a person about to speak?
- Could any other business use the same first line? If so, make it more specific.`, `
La gente decide muy rápido si un video es para ella. Tu apertura tiene un solo trabajo: que la persona correcta se reconozca.

Eso no es lo mismo que impresionar a todo el mundo. "¿Tus velas se hunden en el centro después de dos usos?" va a perder a quien no compra velas. Está bien. Quien sí las compra acaba de detenerse.

## Una buena apertura tiene dos partes
- Una pista: una palabra, un objeto o una situación que tu cliente ya conoce.
- Reconocimiento: la sensación de "esa soy yo" o "ese soy yo".

## Revisa la tuya
- ¿Se entiende para quién es sin sonido?
- ¿La imagen muestra el tema, o solo a alguien a punto de hablar?
- ¿Cualquier otro negocio podría usar la misma primera frase? Entonces hazla más específica.`],
    ['Open Script Lab and write three different Cue lines for your next reel. Keep the one your best customer would say out loud.', 'Abre el Laboratorio de guiones y escribe tres Pistas distintas para tu próximo reel. Quédate con la que tu mejor cliente diría en voz alta.']),
    L('hooks-2', 4, 'opening', ['Six openings you can use today', 'Seis aperturas que puedes usar hoy'], [`
You don't need a new idea every time. Pick a type of opening and fill it with your own details.

- The situation: "It's Friday, 5 pm, and the order still hasn't arrived."
- The mistake: "Most people water this plant on the wrong day."
- The result first: show the finished cake, then go back to the flour.
- The question they already ask: "Do I really need a primer?"
- The surprise: "We stopped selling our best seller."
- The proof: "This is the same shirt after 50 washes."

Only promise what the video delivers. If the opening says 50 washes, show the shirt after 50 washes. An opening that overpromises may get the view, but it costs you trust.

Say it, show it and write it. When the voice, the picture and the on-screen text all point to the same idea, it lands faster.`, `
No necesitas una idea nueva cada vez. Elige un tipo de apertura y llénalo con tus propios detalles.

- La situación: "Viernes, 5 de la tarde, y el pedido todavía no llega."
- El error: "Casi todos riegan esta planta el día equivocado."
- El resultado primero: muestra el pastel terminado y luego regresa a la harina.
- La pregunta que ya te hacen: "¿De verdad necesito un primer?"
- La sorpresa: "Dejamos de vender nuestro producto más vendido."
- La prueba: "Esta es la misma camisa después de 50 lavadas."

Promete solo lo que el video cumple. Si dices 50 lavadas, muestra la camisa después de 50 lavadas. Una apertura que exagera puede ganar la vista, pero te cuesta confianza.

Dilo, muéstralo y escríbelo. Cuando la voz, la imagen y el texto en pantalla apuntan a la misma idea, se entiende más rápido.`],
    ['Take one reel idea and write it with two different opening types. Save both as scripts so you can compare them later.', 'Toma una idea de reel y escríbela con dos tipos de apertura distintos. Guarda los dos guiones para compararlos después.']),
    L('hooks-3', 3, 'intro', ['Cut the slow start', 'Corta el inicio lento'], [`
The slow start is the easiest problem to fix, because you only have to delete.

## What to remove
- Greetings: "Hi everyone, welcome back."
- Your name and business. It's already written above the video.
- "Today I want to talk to you about…"
- The breath, the step back from the camera, the hand leaving the button.

## A simple way to find the real start
Read your script out loud. Stop at the first line that would make a customer look up. Delete everything before it.

Most of what you delete isn't needed. If one piece of it is, add it after the opening as a single line of context.`, `
El inicio lento es el problema más fácil de arreglar, porque solo hay que borrar.

## Qué quitar
- Saludos: "Hola a todos, bienvenidos otra vez."
- Tu nombre y tu negocio. Ya están escritos arriba del video.
- "Hoy les quiero hablar de…"
- La respiración, el paso atrás, la mano que suelta el botón.

## Una forma sencilla de encontrar el inicio real
Lee tu guion en voz alta. Detente en la primera línea que haría que un cliente levante la mirada. Borra todo lo anterior.

Casi nada de lo que borras hace falta. Si una parte sí, ponla después de la apertura como una sola línea de contexto.`],
    ['Paste your last script into Script Lab. If the second beat starts after 4 seconds, cut words until it doesn’t.', 'Pega tu último guion en el Laboratorio. Si la segunda parte empieza después de los 4 segundos, quita palabras hasta que no sea así.']),
  ] },
  { id: 'abt', title: { en: 'Script structure: And / But / Therefore', es: 'Estructura del guion: Y / Pero / Por eso' }, about: { en: 'Turn a list of facts into a story.', es: 'Convierte una lista de datos en una historia.' }, lessons: [
    L('abt-1', 4, 'gap', ['Three words that make a story', 'Tres palabras que hacen una historia'], [`
Many scripts are a list: this, and this, and this. Everything is true and nothing pulls you forward.

And / But / Therefore fixes that. Scientist and filmmaker Randy Olson teaches it as a template, building on a writing rule from the creators of South Park.

- And sets the scene: what is normal, what we all agree on.
- But turns it: the problem, the surprise, the thing in the way.
- Therefore moves it on: what you did, what changed, what to do now.

## Before
"We make sourdough, and we use local flour, and we bake every morning."

## After
"We bake sourdough every morning and it sells out by ten. But the last loaves were always a bit dry. Therefore we changed one thing: we bake twice."

You don't have to say the word "therefore". "So" works, and sometimes a cut to the next picture is enough.`, `
Muchos guiones son una lista: esto, y esto, y esto. Todo es cierto y nada te lleva hacia adelante.

Y / Pero / Por eso lo arregla. El científico y cineasta Randy Olson lo enseña como plantilla, a partir de una regla de escritura de los creadores de South Park.

- Y prepara la escena: lo normal, lo que todos aceptamos.
- Pero le da un giro: el problema, la sorpresa, el obstáculo.
- Por eso la hace avanzar: lo que hiciste, lo que cambió, lo que toca hacer.

## Antes
"Hacemos pan de masa madre, y usamos harina local, y horneamos cada mañana."

## Después
"Horneamos pan de masa madre cada mañana y se acaba a las diez. Pero los últimos siempre salían un poco secos. Por eso cambiamos una cosa: horneamos dos veces."

No tienes que decir "por eso". "Así que" funciona, y a veces basta con cortar a la siguiente imagen.`],
    ['Write your next reel in three sentences: one And, one But, one Therefore. Then paste it into Script Lab.', 'Escribe tu próximo reel en tres frases: una Y, una Pero, una Por eso. Luego pégalo en el Laboratorio.']),
    L('abt-2', 3, 'but', ['Find your But', 'Encuentra tu Pero'], [`
If a script feels flat, the But is usually missing. Without it there is no reason to wait for the ending.

## Where to look for it
- What did you believe before you learned better?
- What goes wrong when people do this on their own?
- What do customers complain about before they find you?
- What nearly stopped you?

## Keep it honest and small
A But doesn't need drama. "But the colour looked different in daylight" is enough. It should be real, specific and quick to understand.

## Keep it early
In a short reel, try to reach the turn within about 12 seconds. If yours comes later, the setup is too long.`, `
Si un guion se siente plano, casi siempre falta el Pero. Sin él no hay razón para esperar el final.

## Dónde buscarlo
- ¿Qué creías antes de aprenderlo bien?
- ¿Qué sale mal cuando la gente lo hace por su cuenta?
- ¿De qué se quejan los clientes antes de encontrarte?
- ¿Qué casi te detuvo?

## Que sea honesto y pequeño
Un Pero no necesita drama. "Pero el color se veía distinto con luz de día" es suficiente. Debe ser real, específico y fácil de entender.

## Que llegue pronto
En un reel corto, intenta llegar al giro en unos 12 segundos. Si el tuyo llega después, la preparación es muy larga.`],
    ['Open a script in Script Lab that has no But. Add one line that starts with “But” and check its start time.', 'Abre en el Laboratorio un guion que no tenga Pero. Añade una línea que empiece con “Pero” y revisa su tiempo de inicio.']),
    L('abt-3', 4, 'takeaway', ['The six beats of a reel', 'Las seis partes de un reel'], [`
Script Lab splits a script into six beats. They are And / But / Therefore, made a little more practical for short video.

- Cue (And): the right person recognises themselves.
- Intro (And): one line of context.
- Gap (And): what they don't know yet. It opens a question.
- But: the problem or surprise.
- Hook (Therefore): the reason to stay. The promise, the reveal or the proof.
- Takeaway + ask (Therefore): one thing to remember, one thing to do.

A 15-second reel may only need four of them. Leave out what you don't need, but keep the But.

## Open a question, then close it
The Gap works because we like to finish what we started. If you open a question and never answer it, people feel tricked.

## One ask
"Follow, like, comment, save and visit the link" is five asks. Choose the one that matters for this reel.`, `
El Laboratorio divide un guion en seis partes. Son Y / Pero / Por eso, un poco más prácticas para video corto.

- Pista (Y): la persona correcta se reconoce.
- Introducción (Y): una línea de contexto.
- Vacío (Y): lo que todavía no sabe. Abre una pregunta.
- Pero: el problema o la sorpresa.
- Gancho (Por eso): la razón para quedarse. La promesa, la revelación o la prueba.
- Conclusión y petición (Por eso): una cosa para recordar, una cosa para hacer.

Un reel de 15 segundos quizá solo necesita cuatro. Quita lo que no necesites, pero conserva el Pero.

## Abre una pregunta y luego ciérrala
El Vacío funciona porque nos gusta terminar lo que empezamos. Si abres una pregunta y nunca la respondes, la gente se siente engañada.

## Una sola petición
"Sígueme, dale like, comenta, guarda y visita el enlace" son cinco peticiones. Elige la que importa para este reel.`],
    ['Build one full script with all six beats in Script Lab. Then remove any beat the story works without.', 'Arma un guion con las seis partes en el Laboratorio. Luego quita cualquier parte que la historia no necesite.']),
  ] },
  { id: 'fix', title: { en: 'Fixing a script with your retention graph', es: 'Arregla un guion con tu gráfica de retención' }, about: { en: 'See which line lost people.', es: 'Mira en qué línea se fue la gente.' }, lessons: [
    L('fix-1', 4, 'opening', ['Read the retention graph', 'Lee la gráfica de retención'], [`
Instagram's retention graph shows how much of your audience is still watching at each moment. You'll find it in the Instagram app, in the insights of a reel. The app doesn't share this graph with other tools, so you mark it by hand in Script Lab.

## Shapes to know
- A steep fall at the start: the opening didn't connect.
- A slow slope: normal. Every video loses people over time.
- A sudden step down: something specific made people leave. This is the useful one.
- A bump up: people went back to watch something again.

## Look at steps, not at the slope
Don't try to fix the whole line. Find the biggest step and ask what was being said right then.`, `
La gráfica de retención de Instagram muestra cuánta de tu audiencia sigue viendo en cada momento. Está en la app de Instagram, en las estadísticas de un reel. La app no comparte esta gráfica con otras herramientas, así que la marcas a mano en el Laboratorio.

## Formas que conviene conocer
- Una caída fuerte al inicio: la apertura no conectó.
- Una bajada lenta: es normal. Todo video pierde gente con el tiempo.
- Un escalón de golpe: algo específico hizo que se fueran. Este es el útil.
- Una subida: la gente regresó a ver algo otra vez.

## Mira los escalones, no la bajada
No intentes arreglar toda la línea. Encuentra el escalón más grande y pregúntate qué se decía en ese momento.`],
    ['Open the insights of your last reel in Instagram. In Script Lab, choose that reel, press play and tap each time the graph steps down.', 'Abre las estadísticas de tu último reel en Instagram. En el Laboratorio, elige ese reel, dale play y toca cada vez que la gráfica baje de golpe.']),
    L('fix-2', 4, 'hook', ['Match the drop to the line', 'Une la caída con la línea'], [`
Once the drops are marked, Script Lab shows which beat they fall in. Each beat tends to lose people for its own reasons.

- Cue: too general, or the picture doesn't match the words.
- Intro: too long, or about you instead of them.
- Gap: the question isn't clear, or they already know the answer.
- But: it comes too late, or it isn't really a problem.
- Hook: it arrives late, or it promises less than the opening did.
- Takeaway: people sense the ending and leave. A small drop here is normal.

## Look a second earlier
People leave just after the thing that lost them. Read the line before the drop too.

It's a clue, not a verdict. One reel can drop for reasons you can't see, such as who it was shown to.`, `
Cuando marcas las caídas, el Laboratorio te muestra en qué parte están. Cada parte suele perder gente por sus propias razones.

- Pista: demasiado general, o la imagen no coincide con las palabras.
- Introducción: muy larga, o habla de ti y no de ellos.
- Vacío: la pregunta no está clara, o ya saben la respuesta.
- Pero: llega muy tarde, o no es un problema de verdad.
- Gancho: llega tarde, o promete menos que la apertura.
- Conclusión: la gente siente el final y se va. Una caída pequeña aquí es normal.

## Mira un segundo antes
La gente se va justo después de lo que la perdió. Lee también la línea anterior a la caída.

Es una pista, no una sentencia. Un reel puede bajar por razones que no ves, como a quién se le mostró.`],
    ['Find the beat with the biggest drop in your last reel and write down, in one sentence, why you think people left there.', 'Encuentra la parte con la caída más grande de tu último reel y escribe en una frase por qué crees que la gente se fue ahí.']),
    L('fix-3', 3, 'but', ['Rewrite one beat, not the whole script', 'Reescribe una parte, no todo el guion'], [`
When a reel underperforms, it's tempting to change everything. Then you can't tell what helped.

## A calmer way
- Copy the script.
- Rewrite only the beat with the biggest drop.
- Read the whole thing aloud, to check the new line still fits.
- Use the same structure on your next topic.

## Three quick rewrites
- Too long: say it in half the words.
- Too vague: swap a general word for a real detail, a number or a name.
- Too late: move it up, and cut whatever was in front of it.

You don't need to post the same reel again. Take the improved beat with you into the next one.`, `
Cuando un reel no funciona, dan ganas de cambiarlo todo. Así no puedes saber qué ayudó.

## Una forma más tranquila
- Copia el guion.
- Reescribe solo la parte con la caída más grande.
- Lee todo en voz alta para comprobar que la línea nueva encaja.
- Usa la misma estructura en tu siguiente tema.

## Tres arreglos rápidos
- Muy larga: dilo con la mitad de las palabras.
- Muy vaga: cambia una palabra general por un detalle real, un número o un nombre.
- Muy tarde: súbela y corta lo que estaba antes.

No tienes que publicar el mismo reel otra vez. Llévate la parte mejorada al siguiente.`],
    ['Duplicate your last script in Script Lab and rewrite only the beat with the biggest drop.', 'Duplica tu último guion en el Laboratorio y reescribe solo la parte con la caída más grande.']),
  ] },
  { id: 'film', title: { en: 'Filming on a phone', es: 'Grabar con el teléfono' }, about: { en: 'Light, sound and framing with what you have.', es: 'Luz, sonido y encuadre con lo que tienes.' }, lessons: [
    L('film-1', 3, 'filming', ['Light: face the window', 'Luz: de frente a la ventana'], [`
Good light matters more than a new phone, and the best light is usually free.

- Turn off the ceiling lights. They put shadows under the eyes and mix colours.
- Stand facing a window, about an arm's length or two away.
- Never put the window behind you, unless you want a dark outline.
- If the sun is harsh, hang a thin white curtain or wait for a cloud.
- For products, put the window to one side. The soft shadow shows the shape.

## Lock it
Press and hold on the subject until the phone locks focus and exposure. Now the picture won't get brighter and darker while you move.

Wipe the lens first. It sounds too simple, but a finger mark makes everything look foggy.`, `
La buena luz importa más que un teléfono nuevo, y la mejor luz casi siempre es gratis.

- Apaga las luces del techo. Hacen sombras bajo los ojos y mezclan colores.
- Ponte de frente a una ventana, a uno o dos brazos de distancia.
- Nunca dejes la ventana detrás de ti, a menos que quieras una silueta oscura.
- Si el sol está fuerte, pon una cortina blanca delgada o espera una nube.
- Para productos, pon la ventana a un lado. La sombra suave muestra la forma.

## Bloquéala
Mantén presionado sobre el sujeto hasta que el teléfono bloquee el enfoque y la exposición. Así la imagen no se aclara ni se oscurece cuando te mueves.

Limpia el lente primero. Suena muy simple, pero una huella hace que todo se vea borroso.`],
    ['Film the same 5 seconds in three spots: under a ceiling light, facing a window and with the window at your side. Compare them.', 'Graba los mismos 5 segundos en tres lugares: bajo la luz del techo, de frente a la ventana y con la ventana a un lado. Compáralos.']),
    L('film-2', 3, 'filming', ['Sound: get closer', 'Sonido: acércate'], [`
People forgive a plain picture sooner than sound they can't understand.

- Get close. Within an arm's length, a phone's own microphone is often good enough.
- Choose a soft room. Curtains, a sofa, a rug or a full wardrobe soak up the echo.
- Turn off the fan, the fridge if you can, and the music.
- Outside, put your back to the wind.
- A small clip-on microphone helps if you film far away or walk around.

## Test it every time
Record ten seconds and listen with headphones. It takes less time than filming everything twice.

If the room is noisy and you can't change it, film the pictures there and record your voice later in a quiet place.`, `
La gente perdona antes una imagen sencilla que un sonido que no se entiende.

- Acércate. A menos de un brazo de distancia, el micrófono del teléfono suele ser suficiente.
- Elige un cuarto suave. Cortinas, un sofá, una alfombra o un clóset lleno absorben el eco.
- Apaga el ventilador, el refrigerador si puedes, y la música.
- Afuera, ponte de espaldas al viento.
- Un micrófono pequeño de solapa ayuda si grabas de lejos o caminando.

## Pruébalo siempre
Graba diez segundos y escúchalos con audífonos. Toma menos tiempo que grabar todo dos veces.

Si el lugar es ruidoso y no puedes cambiarlo, graba ahí las imágenes y graba tu voz después en un lugar tranquilo.`],
    ['Read your Cue line in two rooms and listen with headphones. Use the one where every word is clear.', 'Lee tu Pista en dos cuartos y escúchala con audífonos. Usa el cuarto donde se entienda cada palabra.']),
    L('film-3', 4, 'filming', ['Framing: leave room for the words', 'Encuadre: deja espacio para el texto'], [`
Hold the phone upright and use the back camera when you can. It's usually the better one.

## Place the subject
- Keep your eyes about a third of the way down from the top.
- Keep faces, products and text away from the edges. Instagram puts its buttons and caption along the bottom and the right side.
- Clear the background. Two or three things that say who you are beat a full shelf.

## Keep it steady
Lean the phone on a stack of books or use a small tripod. If you film by hand, hold it with both hands and your elbows against your body.

## Film by beats
You don't need one perfect take. Film each beat of your script on its own, and change the distance between them: one wide, one close, one of the hands. The edit will be much easier.`, `
Pon el teléfono en vertical y usa la cámara trasera cuando puedas. Casi siempre es la mejor.

## Ubica el sujeto
- Deja los ojos más o menos a un tercio desde arriba.
- Mantén caras, productos y texto lejos de los bordes. Instagram pone sus botones y el texto abajo y a la derecha.
- Despeja el fondo. Dos o tres cosas que digan quién eres funcionan mejor que un estante lleno.

## Que no se mueva
Apoya el teléfono en unos libros o usa un trípode pequeño. Si grabas a mano, sujétalo con las dos manos y los codos pegados al cuerpo.

## Graba por partes
No necesitas una toma perfecta. Graba cada parte del guion por separado y cambia la distancia: una abierta, una cerrada, una de las manos. Editar será mucho más fácil.`],
    ['Open a script and plan one shot per beat: wide, close or hands. Then film them in that order.', 'Abre un guion y planea una toma por parte: abierta, cerrada o de manos. Luego grábalas en ese orden.']),
  ] },
  { id: 'edit', title: { en: 'Editing basics', es: 'Edición básica' }, about: { en: 'Cuts, captions and pacing.', es: 'Cortes, subtítulos y ritmo.' }, lessons: [
    L('edit-1', 3, 'pacing', ['Cut the air', 'Corta el aire'], [`
Your first edit should only remove things.

- Trim the start to the first word, or a frame before it.
- Cut pauses, "um", and sentences you started twice.
- Cut any line that repeats what the picture already shows.
- End as soon as the ask is finished.

## Change the picture with a reason
Cut when the idea changes: a new beat, a new step, a detail they need to see. Constant cuts with no reason are tiring.

## Leave one pause
Keep a short breath just before the But or the reveal. If everything is fast, nothing feels important.

Watch it once without sound, then once without looking. If you get lost in either one, that's the place to fix.`, `
Tu primera edición solo debe quitar cosas.

- Recorta el inicio hasta la primera palabra, o un cuadro antes.
- Quita pausas, "eh" y frases que empezaste dos veces.
- Quita cualquier línea que repita lo que la imagen ya muestra.
- Termina en cuanto acabe la petición.

## Cambia la imagen con una razón
Corta cuando cambie la idea: una parte nueva, un paso nuevo, un detalle que hay que ver. Los cortes constantes sin razón cansan.

## Deja una pausa
Conserva un respiro corto justo antes del Pero o de la revelación. Si todo va rápido, nada se siente importante.

Míralo una vez sin sonido y otra vez sin mirar la pantalla. Si te pierdes en alguna, ahí está lo que hay que arreglar.`],
    ['Take a finished reel and remove 3 seconds without losing the meaning.', 'Toma un reel terminado y quítale 3 segundos sin perder el sentido.']),
    L('edit-2', 3, 'captions', ['Captions people can read', 'Subtítulos que se pueden leer'], [`
Many people watch without sound, and some can't hear it. Captions let them follow you.

- Turn on automatic captions, then read every line. Names, prices and product words are often wrong.
- Show one short line at a time, two at most.
- Use strong contrast: light text on a dark box, or the other way round.
- Keep captions in the same place, clear of the buttons at the bottom and on the right.

## Captions are not the title
The title on screen gives the reason to watch. It should add to what you say in the first seconds. Three to seven words are plenty.

Give people time. If you can't read a line aloud twice before it disappears, it's too fast or too long.`, `
Mucha gente ve los videos sin sonido, y algunas personas no pueden oírlo. Los subtítulos les permiten seguirte.

- Activa los subtítulos automáticos y luego lee cada línea. Nombres, precios y productos suelen salir mal.
- Muestra una línea corta a la vez, dos como máximo.
- Usa buen contraste: texto claro sobre un fondo oscuro, o al revés.
- Mantén los subtítulos en el mismo lugar, lejos de los botones de abajo y de la derecha.

## Los subtítulos no son el título
El título en pantalla da la razón para ver. Debe sumar a lo que dices en los primeros segundos. De tres a siete palabras bastan.

Da tiempo. Si no alcanzas a leer una línea dos veces en voz alta antes de que desaparezca, va muy rápido o es muy larga.`],
    ['Watch your last reel with the sound off. Write down the first moment you stop understanding it.', 'Mira tu último reel sin sonido. Anota el primer momento en que dejas de entenderlo.']),
    L('edit-3', 3, 'length', ['How long should it be?', '¿Cuánto debe durar?'], [`
As long as the story needs, and not a second more. There is no perfect length.

## A practical way to decide
- Write the script and look at the spoken time in Script Lab.
- Remove one beat. Does the story still work? Leave it out.
- If you have two takeaways, you have two reels.

## Seconds and share
Average watch time tells you how many seconds people stay. Compare it with the length. 8 seconds of a 12-second reel is a very different result from 8 seconds of a 60-second one.

That's why Script Lab asks for the length of your video. It lets you compare a short reel with a long one fairly.

If your average stays at about the same second in every reel, move the important part before that second.`, `
Lo que la historia necesite, y ni un segundo más. No existe una duración perfecta.

## Una forma práctica de decidir
- Escribe el guion y mira el tiempo hablado en el Laboratorio.
- Quita una parte. ¿La historia todavía funciona? Déjala fuera.
- Si tienes dos conclusiones, tienes dos reels.

## Segundos y porcentaje
El tiempo promedio te dice cuántos segundos se queda la gente. Compáralo con la duración. 8 segundos de un reel de 12 es un resultado muy distinto a 8 segundos de uno de 60.

Por eso el Laboratorio te pide la duración del video. Así puedes comparar de forma justa un reel corto con uno largo.

Si tu promedio se queda más o menos en el mismo segundo en todos tus reels, pon lo importante antes de ese segundo.`],
    ['Open your longest script and cut it by a third in Script Lab. Read both versions aloud.', 'Abre tu guion más largo y recórtalo una tercera parte en el Laboratorio. Lee las dos versiones en voz alta.']),
  ] },
  { id: 'insights', title: { en: 'Reading your insights', es: 'Entiende tus estadísticas' }, about: { en: 'Know which number answers which question.', es: 'Qué número responde a cada pregunta.' }, lessons: [
    L('insights-1', 4, 'opening', ['Which number answers which question', 'Qué número responde a cada pregunta'], [`
You don't need every number. Start with the question.

- Did people see it? Reach: how many accounts saw it at least once. Views count every play, so they are higher.
- Did the opening work? Skip rate: the share of views where someone left in the first 3 seconds. Lower is better.
- Did they stay? Average watch time, compared with the length of the video.
- Was it useful? Saves.
- Was it worth passing on? Shares.
- Did it help the business? Messages, bookings and sales. Instagram can't count these for you, so ask new customers how they found you.

Views feel good, but a reel with few views and three bookings did its job.`, `
No necesitas todos los números. Empieza por la pregunta.

- ¿La vieron? Alcance: cuántas cuentas lo vieron al menos una vez. Las vistas cuentan cada reproducción, por eso son más.
- ¿Funcionó la apertura? Tasa de omisión: el porcentaje de vistas en que alguien se fue en los primeros 3 segundos. Más bajo es mejor.
- ¿Se quedaron? Tiempo promedio de visualización, comparado con la duración del video.
- ¿Fue útil? Guardados.
- ¿Valía la pena enviarlo? Compartidos.
- ¿Ayudó al negocio? Mensajes, reservas y ventas. Instagram no puede contarlos por ti, así que pregunta a los clientes nuevos cómo te encontraron.

Las vistas se sienten bien, pero un reel con pocas vistas y tres reservas cumplió su trabajo.`],
    ['Open a reel in Script Lab and answer in one sentence each: did they see it, did they stay, was it useful?', 'Abre un reel en el Laboratorio y responde en una frase cada una: ¿lo vieron?, ¿se quedaron?, ¿fue útil?']),
    L('insights-2', 3, 'opening', ['Compare fairly', 'Compara de forma justa'], [`
A number on its own says very little. Compare it with your own usual result, not with someone else's account.

## Fair comparisons
- Same kind of post: a reel with a reel.
- Same age: numbers keep growing, and Instagram's can arrive up to 48 hours late. Wait a few days before you judge.
- Similar purpose: a tutorial tends to be saved, a joke tends to be shared.

## Find your normal
Look at your last ten reels and find the middle one for average watch time. That's your normal. Now "good" has a meaning: better than your middle.

## Don't trust one post
One reel that takes off can be luck. When the same choice works three times, you probably have something.`, `
Un número solo dice muy poco. Compáralo con tu propio resultado habitual, no con la cuenta de otra persona.

## Comparaciones justas
- El mismo tipo de publicación: un reel con un reel.
- La misma edad: los números siguen creciendo, y los de Instagram pueden llegar hasta 48 horas tarde. Espera unos días antes de juzgar.
- Un propósito parecido: un tutorial se suele guardar, un chiste se suele compartir.

## Encuentra tu normal
Mira tus últimos diez reels y busca el de en medio en tiempo promedio. Ese es tu normal. Ahora "bueno" significa algo: mejor que el de en medio.

## No confíes en una sola publicación
Un reel que despega puede ser suerte. Cuando la misma decisión funciona tres veces, probablemente encontraste algo.`],
    ['Write down the average watch time of your last ten reels, or as many as you have. Mark the middle one.', 'Anota el tiempo promedio de tus últimos diez reels, o los que tengas. Marca el de en medio.']),
    L('insights-3', 3, 'opening', ['A ten-minute monthly review', 'Una revisión mensual de diez minutos'], [`
Pick one day a month. Make coffee. Answer three questions.

- What held people? Take the two reels with the best watch time. What do their openings have in common?
- What lost people? Take the one with the biggest early drop. Which beat was it?
- What did customers mention? A comment, a message or something said in the shop counts more than a like.

## Leave with one decision
Write one sentence: "Next month I'll try…" That's all you need.

If you leave with ten ideas, you'll do none of them. Keep the others on a list for later.`, `
Elige un día al mes. Prepárate un café. Responde tres preguntas.

- ¿Qué mantuvo a la gente? Toma los dos reels con mejor tiempo de visualización. ¿Qué tienen en común sus aperturas?
- ¿Qué los perdió? Toma el que tuvo la caída más grande al principio. ¿Qué parte fue?
- ¿Qué mencionaron los clientes? Un comentario, un mensaje o algo que te dijeron en la tienda vale más que un like.

## Sal con una sola decisión
Escribe una frase: "El próximo mes voy a probar…" Eso es todo lo que necesitas.

Si sales con diez ideas, no harás ninguna. Guarda las demás en una lista para después.`],
    ['Do the review for last month now and write your one sentence.', 'Haz ahora la revisión del mes pasado y escribe tu frase.']),
  ] },
  { id: 'direct', title: { en: 'Directing yourself: test one thing per post', es: 'Dirígete: prueba una cosa por publicación' }, about: { en: 'Get better on purpose.', es: 'Mejora a propósito.' }, lessons: [
    L('direct-1', 3, 'opening', ['Why only one thing', 'Por qué solo una cosa'], [`
Say you change the opening, the music and the length, and the reel does better. Which one helped? You can't know, so you can't repeat it.

Change one thing and keep the rest as similar as you can. Then the result teaches you something, even when it's worse.

## How to choose it
- Start with the beat where the biggest drop happens.
- If there's no clear drop, start with the opening. Everyone sees it.
- Pick something you can do again. A lucky location isn't a method.

A test that doesn't work isn't a failure. It tells you to stop spending time on that.`, `
Digamos que cambias la apertura, la música y la duración, y al reel le va mejor. ¿Cuál ayudó? No lo puedes saber, así que no lo puedes repetir.

Cambia una cosa y deja lo demás lo más parecido posible. Así el resultado te enseña algo, incluso cuando sale peor.

## Cómo elegirla
- Empieza por la parte donde está la caída más grande.
- Si no hay una caída clara, empieza por la apertura. Todos la ven.
- Elige algo que puedas volver a hacer. Un lugar con suerte no es un método.

Una prueba que no funciona no es un fracaso. Te dice que dejes de gastar tiempo en eso.`],
    ['Review your last reel in Script Lab and choose the one thing to change in the next.', 'Revisa tu último reel en el Laboratorio y elige la única cosa que vas a cambiar en el siguiente.']),
    L('direct-2', 3, 'opening', ['Direct yourself on camera', 'Dirígete frente a la cámara'], [`
You're the talent and the director. Do one job at a time.

## Before: director
- Know the one feeling this reel should leave.
- Read the script aloud twice. Change any word you'd never say.
- Decide your first and last line. The middle can be looser.

## During: talent
- Look at the lens, not at yourself on the screen.
- Imagine one real customer and talk to that person.
- Do one take with too much energy. It often looks just right.
- Record three takes of the opening. It's worth the extra minute.

## After: director again
Take a break before you choose. Judge the message, not your hair.`, `
Eres quien actúa y quien dirige. Haz un trabajo a la vez.

## Antes: dirección
- Ten clara la sensación que debe dejar este reel.
- Lee el guion en voz alta dos veces. Cambia cualquier palabra que nunca dirías.
- Decide tu primera y tu última línea. Lo de en medio puede ser más libre.

## Durante: actuación
- Mira el lente, no tu imagen en la pantalla.
- Imagina a un cliente real y háblale a esa persona.
- Haz una toma con demasiada energía. Muchas veces se ve justo bien.
- Graba tres tomas de la apertura. Vale la pena el minuto extra.

## Después: dirección otra vez
Descansa antes de elegir. Juzga el mensaje, no tu pelo.`],
    ['Film three takes of the same opening: calm, normal and too much. Ask someone which one they’d keep watching.', 'Graba tres tomas de la misma apertura: tranquila, normal y exagerada. Pregunta a alguien cuál seguiría viendo.']),
    L('direct-3', 3, 'opening', ['Read the result and choose the next test', 'Lee el resultado y elige la siguiente prueba'], [`
When the new reel has been up for a few days, link it to your test. You'll see one of three results.

- Better: people watched more of it. Keep the change and test something else.
- About the same: less than 5% either way. The change probably wasn't what mattered.
- Worse: go back to the old way. You learned it cheaply.

## Be careful with big conclusions
Two reels are never identical. The topic, the day and the audience all move the numbers. Treat one result as a hint. If it works again, trust it more.

## Keep the habit small
Review, pick one thing, film, compare. If you post once a week, that's about fifty small lessons a year, all about your own customers.`, `
Cuando el nuevo reel lleve unos días publicado, conéctalo con tu prueba. Verás uno de tres resultados.

- Mejor: la gente vio más del video. Conserva el cambio y prueba otra cosa.
- Más o menos igual: menos de 5% hacia cualquier lado. Quizá ese cambio no era lo importante.
- Peor: vuelve a la forma anterior. Lo aprendiste a bajo costo.

## Cuidado con las conclusiones grandes
Dos reels nunca son idénticos. El tema, el día y la audiencia mueven los números. Toma un resultado como una señal. Si vuelve a funcionar, confía más.

## Que el hábito sea pequeño
Revisa, elige una cosa, graba, compara. Si publicas una vez por semana, son unas cincuenta pequeñas lecciones al año, todas sobre tus propios clientes.`],
    ['Finish the test you have running, or start your first one from the review of your last reel.', 'Termina la prueba que tienes en curso, o empieza la primera desde la revisión de tu último reel.']),
  ] },
];
