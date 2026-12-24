/* Cres's tips, page by page: short things worth knowing on the page you're on (js/cb-cres.js shows them).
   Each tip is [English, Spanish]. "client" tips are for clients and their teams, "studio" tips for designers.
   Only say what the page really does: when a button is renamed or removed, change its tip too. */
(function () {
  const client = {
    "/calendar/home.html": [
      ["“Your next best move” is worked out from your own dashboard. Start there when you only have a few minutes.", "“Tu próximo mejor paso” sale de tu propio panel. Empieza por ahí cuando tengas solo unos minutos."],
      ["Looking for a file? Open me and press Find a file. Part of its name is enough.", "¿Buscas un archivo? Ábreme y pulsa Buscar archivo. Basta con una parte del nombre."]],
    "/calendar/": [
      ["Tap a post to see it the way it will look on your profile, then approve it or ask for changes.", "Toca una publicación para verla como quedará en tu perfil, y luego apruébala o pide cambios."],
      ["When you ask for changes, say what you'd like instead. “Use the photo of the blue box” gets you there faster than “I don't like it”.", "Cuando pidas cambios, di qué prefieres. “Usa la foto de la caja azul” ayuda más que “no me gusta”."]],
    "/calendar/make.html": [
      ["Pick a template and fill in a few words. Your colors and fonts are already in it.", "Elige una plantilla y escribe unas palabras. Tus colores y letras ya están puestos."],
      ["Not sure about a post? “Ask my designer to check it” sends it over before anyone sees it.", "¿Tienes dudas con una publicación? Pide a tu diseñadora que la revise antes de que alguien la vea."],
      ["Save as draft keeps your work. You'll find it under Drafts, on this same page.", "Guardar como borrador conserva tu trabajo. Lo encuentras en Borradores, en esta misma página."]],
    "/calendar/brand.html": [
      ["Tap a color code to copy it, then paste it into any other app.", "Toca el código de un color para copiarlo y pégalo en cualquier otra aplicación."],
      ["Working with a printer or a sign maker? Download the PDF and send them the whole guide.", "¿Trabajas con una imprenta o un rotulista? Descarga el PDF y envíales la guía completa."]],
    "/calendar/assets.html": [
      ["Photos you upload here can be used by your designer in posts and catalogs, so add new ones when you take them.", "Tu diseñadora puede usar en publicaciones y catálogos las fotos que subas aquí, así que añádelas cuando las tomes."]],
    "/calendar/products.html": [
      ["Keep prices and photos up to date here. Your posts, menus and website all start from this list.", "Mantén al día los precios y las fotos aquí. Tus publicaciones, menús y tu web parten de esta lista."],
      ["A photo in daylight, with a plain background, works almost everywhere.", "Una foto con luz del día y fondo liso sirve casi para todo."]],
    "/calendar/events.html": [
      ["Add events as soon as you know the date. Your designer plans the posts and stories around them.", "Añade los eventos en cuanto sepas la fecha. Tu diseñadora planifica las publicaciones y las historias alrededor."]],
    "/calendar/documents.html": [
      ["Your agreement, invoices, catalogs and strategy are here, in folders. You can sign the agreement right on this page.", "Aquí están tu contrato, facturas, catálogos y estrategia, en carpetas. Puedes firmar el contrato en esta misma página."]],
    "/calendar/catalogs.html": [
      ["Open a catalog to edit it or make a PDF. Your products are ready to place in it.", "Abre un catálogo para editarlo o hacer un PDF. Tus productos están listos para colocar."]],
    "/calendar/messages.html": [
      ["One chat for each subject keeps things easy to find later. + New chat starts one.", "Un chat para cada tema ayuda a encontrar todo después. Empieza uno con + Nuevo chat."]],
    "/calendar/links.html": [
      ["Put this page's link in your Instagram, Facebook and TikTok profiles. Under Clicks you can see which buttons people use.", "Pon el enlace de esta página en tus perfiles de Instagram, Facebook y TikTok. En Clics ves qué botones usa la gente."],
      ["There's a QR code here too, ready to download for your counter, your packaging or your menu.", "También hay un código QR para descargar y poner en tu mostrador, tus empaques o tu menú."],
      ["The Order page tab shows your products so people can pick what they want and send you the order by WhatsApp.", "La pestaña Página de pedidos muestra tus productos para que la gente elija y te mande el pedido por WhatsApp."]],
    "/calendar/boards.html": [
      ["A board can send the reminders for you. Look under Automations.", "Un tablero puede enviar los recordatorios por ti. Mira en Automatizaciones."],
      ["Switch to the Kanban view and drag a card to change its status.", "Cambia a la vista Kanban y arrastra una tarjeta para cambiar su estado."]],
    "/calendar/drive.html": [
      ["You decide who on your team opens each folder. Look for “Who opens it” in the folder's menu.", "Tú decides quién de tu equipo abre cada carpeta. Busca “Quién la abre” en el menú de la carpeta."]],
    "/calendar/sheets.html": [
      ["You can bring in a spreadsheet you already have, .xlsx or .csv, and Save to Files keeps it with your documents.", "Puedes traer una hoja que ya tengas, .xlsx o .csv, y guardarla con el resto de tus archivos."]],
    "/calendar/review.html": [
      ["Tap anywhere on the page to leave a comment, or switch to Change text and write it the way you want it.", "Toca cualquier parte de la página para dejar un comentario, o cambia el texto directamente y escríbelo a tu gusto."]],
    "/calendar/settings.html": [
      ["Don't want something in your posts? Write it under Content limits and your designer will see it.", "¿Hay algo que no quieres en tus publicaciones? Escríbelo en los límites de contenido y tu diseñadora lo verá."],
      ["You can change the language and switch between light and dark here.", "Aquí puedes cambiar el idioma y elegir entre claro y oscuro."]]
  };
  const studio = {
    "/desk/": [["Needs you lists what's waiting for an answer. Clear it first and the rest of the day is yours.", "“Needs you” reúne lo que espera una respuesta. Empieza por ahí y el resto del día es tuyo."]],
    "/calendar/": [
      ["In the month view, a post's menu has Change posting time, so you can move several posts without opening them.", "En la vista de mes, el menú de una publicación tiene Change posting time: mueves varias sin abrirlas."],
      ["Preview as client shows this calendar the way they see it.", "Preview as client muestra este calendario como lo ve el cliente."]],
    "/desk/clients.html": [["“See it as the client” opens their dashboard, handy before you send them there.", "“See it as the client” abre su panel, útil antes de enviarlos allí."]],
    "/desk/invoices.html": [["A draft invoice stays with you until you press Send to client.", "Una factura en borrador se queda contigo hasta que pulses Send to client."]],
    "/desk/templates.html": [["Early ideas go in Drafts. Clients never see those until you publish one as a template.", "Las ideas van en Drafts. Los clientes no las ven hasta que publiques una como plantilla."]],
    "/desk/assets.html": [["Files a client sent wait at the top of their library. Add the good ones, hide the rest.", "Los archivos que envía un cliente esperan en su biblioteca. Añade los buenos y oculta el resto."]],
    "/desk/messages.html": [["New requests from your site and form answers land here too, next to the client chats.", "Aquí llegan también las solicitudes de tu web y las respuestas de formularios, junto a los chats."]],
    "/desk/tasks.html": [["In the Kanban view, drag a card to move a request along. The follow-ups handle the reminders.", "En la vista Kanban, arrastra una tarjeta para avanzar una solicitud. Los seguimientos se ocupan de recordar."]],
    "/desk/storage.html": [["Check for missing files looks at every post, product and template and lists any file it can't find.", "Check for missing files revisa cada publicación, producto y plantilla, y te dice qué archivo falta."]],
    "/desk/mockups.html": [["Share with the client sends the picture only. The editable mockup stays with the studio.", "Al compartir con el cliente solo va la imagen. El mockup editable se queda en el estudio."]],
    "/desk/circle.html": [["Public posts also show in full on the journal. Members-only ones show there as a locked preview.", "Las entradas públicas salen completas en el diario. Las de miembros salen como vista previa bloqueada."]],
    "/desk/cres.html": [["Approve a good AI answer and I'll use it from then on, without asking the AI again.", "Aprueba una buena respuesta de la IA y la usaré desde entonces, sin volver a preguntarle."]],
    "/calendar/catalog.html": [
      ["Double-click a set of product spots to design its card.", "Haz doble clic en un grupo de espacios de producto para diseñar su tarjeta."],
      ["Colour and photos should run past the red line, to the page edge, so nothing white shows after cutting.", "El color y las fotos deben pasar la línea roja hasta el borde, para que no quede blanco al cortar."]],
    "/calendar/video.html": [["Space plays and pauses. Tap a clip in the timeline to trim it.", "La barra espaciadora reproduce y pausa. Toca un clip en la línea de tiempo para recortarlo."]]
  };
  const norm = (p) => p.replace(/index\.html$/, "");
  window.cbCresTips = { client, studio, for: (path, isClient) => (isClient ? client : studio)[norm(path)] || [] };
})();
