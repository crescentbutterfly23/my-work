/* Starting draft of the client agreement, written from Natalie's plan (setup payment, monthly plan, extras billed
   separately). It is a DRAFT for her or a lawyer to review before any client signs it — not legal advice.
   {{…}} fields are filled in per client in the Studio. Simple markup: "## " heading, "- " list item, blank line = paragraph. */
window.CB_CONTRACT_DEFAULT = {
  law: 'the State of Florida, United States',
  en: `## Client service agreement

This agreement is between **Crescent Butterfly LLC** ("the studio") and **{{client}}** ("the client"), starting on **{{start}}**.

## 1. What the studio does

**Setup.** After the setup payment, the studio sets the client up in the Crescent Butterfly Studio: a brand kit, post templates the client can use, and a strategy to grow the client's online presence (or reach the goal the client hired the studio for), based on the client's industry.

**Monthly plan.** Each month the studio provides its basic services, including social media management: planning, designing and scheduling posts in the content calendar for the client's approval. The plan also includes: {{benefits}}.

**Extras.** Anything outside the monthly plan (for example print pieces, websites, packaging, extra campaigns or photography) is quoted and billed separately before the work starts.

## 2. Fees and payment

- Setup payment: **{{setupFee}}**, paid before setup work starts.
- Monthly plan: **{{monthlyFee}}** per month, due on day **{{dueDay}}** of each month.
- Extras: as quoted and accepted in writing (a message in the Studio counts).
- Invoices are sent through the Studio. If a payment is more than 15 days late, the studio may pause work until it is paid.

## 3. Approvals and content

- Posts are shared in the content calendar for the client's approval. The client approves, or asks for changes, in the Studio.
- The client is responsible for the accuracy of the information they provide (prices, dates, product details, claims) and confirms they have the right to use any photos, videos, logos, music or text they send.
- The studio does not publish anything the client has not approved, unless the client turns on automatic publishing for their own posts.

## 4. Accounts and access

The client connects their own social media accounts through the official sign-in of each platform. The studio never asks for the client's passwords. The client can disconnect at any time.

## 5. Ownership

- Once paid in full, the client owns the final designs made for them (logos, posts, graphics) and may use them as they wish.
- The templates, tools and the Studio itself remain the studio's; the client may use them while the agreement is active.
- The studio may show the work in its portfolio and social media, unless the client asks in writing for a piece to stay private.

## 6. Confidentiality

Both sides keep private information they learn from each other confidential, including unreleased products, prices and business plans, during and after this agreement.

## 7. Term and cancellation

- The monthly plan continues month to month.
- Either side may end it with **30 days'** written notice (a message in the Studio counts). Work already approved or paid for is delivered.
- The setup payment is not refundable once setup work has started.
- When the agreement ends, the client keeps their final paid designs. Access to the Studio and its templates ends.

## 8. Limits

The studio does its best to help the client grow, but cannot guarantee specific results such as followers, reach or sales, nor control changes made by social media platforms. The studio's total responsibility under this agreement is limited to the fees paid in the last three months.

## 9. General

- Changes to this agreement must be agreed by both sides in writing.
- This agreement is governed by the laws of {{law}}.
- Both sides agree that signing electronically in the Studio is as valid as a handwritten signature.`,
  es: `## Acuerdo de servicios para clientes

Este acuerdo es entre **Crescent Butterfly LLC** ("el estudio") y **{{client}}** ("el cliente"), a partir del **{{start}}**.

## 1. Qué hace el estudio

**Configuración inicial.** Tras el pago inicial, el estudio configura al cliente en el Studio de Crescent Butterfly: un kit de marca, plantillas de publicaciones que el cliente puede usar y una estrategia para hacer crecer su presencia en línea (o alcanzar el objetivo por el que contrató al estudio), basada en la industria del cliente.

**Plan mensual.** Cada mes el estudio presta sus servicios básicos, incluida la gestión de redes sociales: planificar, diseñar y programar publicaciones en el calendario de contenido para la aprobación del cliente. El plan también incluye: {{benefits}}.

**Extras.** Todo lo que quede fuera del plan mensual (por ejemplo impresos, sitios web, empaques, campañas adicionales o fotografía) se cotiza y se cobra por separado antes de empezar.

## 2. Precios y pagos

- Pago inicial: **{{setupFee}}**, antes de comenzar la configuración.
- Plan mensual: **{{monthlyFee}}** al mes, con vencimiento el día **{{dueDay}}** de cada mes.
- Extras: según la cotización aceptada por escrito (un mensaje en el Studio es válido).
- Las facturas se envían por el Studio. Si un pago se retrasa más de 15 días, el estudio puede pausar el trabajo hasta recibirlo.

## 3. Aprobaciones y contenido

- Las publicaciones se comparten en el calendario de contenido para que el cliente las apruebe o pida cambios en el Studio.
- El cliente es responsable de la exactitud de la información que aporta (precios, fechas, detalles de productos, afirmaciones) y confirma que tiene derecho a usar las fotos, videos, logos, música o textos que envía.
- El estudio no publica nada que el cliente no haya aprobado, salvo que el cliente active la publicación automática de sus propias publicaciones.

## 4. Cuentas y acceso

El cliente conecta sus propias cuentas de redes sociales mediante el inicio de sesión oficial de cada plataforma. El estudio nunca pide las contraseñas del cliente. El cliente puede desconectarlas cuando quiera.

## 5. Propiedad

- Una vez pagado en su totalidad, el cliente es dueño de los diseños finales hechos para él (logos, publicaciones, gráficos) y puede usarlos como desee.
- Las plantillas, las herramientas y el Studio siguen siendo del estudio; el cliente puede usarlos mientras el acuerdo esté vigente.
- El estudio puede mostrar el trabajo en su portafolio y redes, salvo que el cliente pida por escrito que una pieza sea privada.

## 6. Confidencialidad

Ambas partes mantienen en reserva la información privada que conozcan de la otra, incluidos productos no lanzados, precios y planes de negocio, durante y después de este acuerdo.

## 7. Duración y cancelación

- El plan mensual continúa mes a mes.
- Cualquiera de las partes puede terminarlo con **30 días** de aviso por escrito (un mensaje en el Studio es válido). El trabajo ya aprobado o pagado se entrega.
- El pago inicial no es reembolsable una vez comenzada la configuración.
- Al terminar el acuerdo, el cliente conserva sus diseños finales pagados. El acceso al Studio y sus plantillas termina.

## 8. Límites

El estudio hace todo lo posible por ayudar al cliente a crecer, pero no puede garantizar resultados concretos como seguidores, alcance o ventas, ni controlar los cambios de las plataformas de redes sociales. La responsabilidad total del estudio bajo este acuerdo se limita a lo pagado en los últimos tres meses.

## 9. General

- Los cambios a este acuerdo deben acordarse por escrito entre ambas partes.
- Este acuerdo se rige por las leyes de {{law}}.
- Ambas partes aceptan que firmar electrónicamente en el Studio es tan válido como una firma a mano.`
};
/* Optional Business Hub add-on: added after the main text only when the studio ticks it for this client.
   Plain wording; a lawyer review is still on Natalie's list. */
window.CB_CONTRACT_DEFAULT.hub = {
  en: `## Add-on: Business Hub

The client has chosen the **Business Hub** add-on for **{{hubFee}}** per month, billed with the monthly plan. It adds the client's own business workspace in the Studio: files, and the other hub tools as they become available (team chat, sales, financials, boards).

- **The client's data belongs to the client.** Files and records the client or their team put in the hub are theirs. The studio only sees what the client's main person shares with it, and uses it only to provide the service.
- **Who sees what.** The client's main person decides which team members open which areas. Contracts, invoices, billing and settings stay with the main person.
- **Where it is kept.** Hub files are kept on the studio's own server, not with outside storage companies. The client can see an activity log of what was opened or changed.
- **Leaving.** The client can export everything at any time. When the add-on or this agreement ends, the client has 30 days to export; after that, or sooner if the client asks, the studio deletes the hub data, except what the law requires it to keep (such as invoices).
- Either side may end the add-on with 30 days' written notice without ending the rest of this agreement.`,
  es: `## Complemento: Business Hub

El cliente ha elegido el complemento **Business Hub** por **{{hubFee}}** al mes, que se cobra junto con el plan mensual. Añade el espacio de trabajo propio del negocio del cliente en el Studio: archivos, y las demás herramientas del hub a medida que estén disponibles (chat del equipo, ventas, finanzas, tableros).

- **Los datos del cliente son del cliente.** Los archivos y registros que el cliente o su equipo pongan en el hub son suyos. El estudio solo ve lo que la persona principal del cliente comparte con él, y solo lo usa para prestar el servicio.
- **Quién ve qué.** La persona principal del cliente decide qué áreas abre cada miembro de su equipo. Los contratos, las facturas, los pagos y la configuración quedan con la persona principal.
- **Dónde se guarda.** Los archivos del hub se guardan en el servidor propio del estudio, no en empresas de almacenamiento externas. El cliente puede ver un registro de lo que se abrió o cambió.
- **Al terminar.** El cliente puede exportar todo en cualquier momento. Cuando el complemento o este acuerdo terminen, el cliente tiene 30 días para exportar; después, o antes si el cliente lo pide, el estudio borra los datos del hub, salvo lo que la ley obligue a conservar (como las facturas).
- Cualquiera de las partes puede terminar el complemento con 30 días de aviso por escrito sin terminar el resto de este acuerdo.`
};
/* Optional Custom tools add-on: tools the studio builds for the client's business (a booking form, an order tracker, a pricing calculator…). */
window.CB_CONTRACT_DEFAULT.tools = {
  en: `## Add-on: Custom tools

The client has chosen the **Custom tools** add-on. The studio builds tools for the client's business needs, for example a booking form, an order tracker or a pricing calculator.

- **Scope.** What each tool does is agreed in writing before work starts (a message in the Studio counts).
- **Price.** Each tool is priced per tool or by the hour, as quoted and accepted before work starts. {{toolsRate}}
- **The client's data.** Data the client or their customers put into a tool belongs to the client. The studio does not use it for anything except running the tool, and the client can export it.
- **Code.** The studio may reuse the general code and know-how behind a tool for other work, but never the client's data, branding or private information.
- **Changes and upkeep.** Maintenance, fixes caused by outside changes, and new features are quoted separately.`,
  es: `## Complemento: Herramientas a medida

El cliente ha elegido el complemento **Herramientas a medida**. El estudio crea herramientas para las necesidades de su negocio, por ejemplo un formulario de reservas, un control de pedidos o una calculadora de precios.

- **Alcance.** Lo que hace cada herramienta se acuerda por escrito antes de empezar (un mensaje en el Studio es válido).
- **Precio.** Cada herramienta se cobra por herramienta o por hora, según la cotización aceptada antes de empezar. {{toolsRate}}
- **Los datos del cliente.** Los datos que el cliente o sus clientes pongan en una herramienta son del cliente. El estudio no los usa para nada más que hacer funcionar la herramienta, y el cliente puede exportarlos.
- **Código.** El estudio puede reutilizar el código general y la experiencia detrás de una herramienta en otros trabajos, pero nunca los datos, la marca ni la información privada del cliente.
- **Cambios y mantenimiento.** El mantenimiento, los arreglos por cambios externos y las funciones nuevas se cotizan aparte.`
};
/* Render the simple markup safely (everything escaped first). */
window.cbContractHtml = function (text, fields) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const filled = String(text || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (fields && fields[k]) ? fields[k] : '[' + k + ']');
  const inl = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  return filled.split(/\n\s*\n/).map((blk) => {
    const lines = blk.split('\n');
    if (lines.every((l) => /^- /.test(l.trim()))) return '<ul>' + lines.map((l) => '<li>' + inl(l.trim().slice(2)) + '</li>').join('') + '</ul>';
    if (/^## /.test(lines[0])) return '<h2>' + inl(lines[0].slice(3)) + '</h2>' + (lines.length > 1 ? '<p>' + inl(lines.slice(1).join(' ')) + '</p>' : '');
    return '<p>' + inl(lines.join(' ')) + '</p>';
  }).join('');
};
window.cbContractFill = function (text, fields) { return String(text || '').replace(/\{\{(\w+)\}\}/g, (m, k) => (fields && fields[k]) ? fields[k] : '[' + k + ']'); };
