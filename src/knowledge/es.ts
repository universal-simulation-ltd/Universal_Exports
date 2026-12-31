import type { Article } from './types'

const articles: Article[] = [
  {
    id: 'what-is-an-export-agreement',
    title: "¿Qué es un acuerdo de exportación?",
    summary: "El acuerdo por escrito entre un vendedor y un comprador de países distintos.",
    group: "Lo básico",
    body: `Un acuerdo de exportación es el registro por escrito de una venta que cruza una frontera. Establece quién vende, quién compra, qué se vende, cuánto cuesta, cómo y cuándo se enviará, y cómo pagará el comprador.

Las ventas cotidianas rara vez necesitan algo tan formal. Las internacionales, por lo general, sí, porque pueden fallar más cosas: la mercancía recorre una larga distancia, pasa por la aduana, puede cambiar de manos varias veces y a menudo se paga antes de que el comprador la haya visto. Un acuerdo claro permite que ambas partes, y cualquiera que más adelante tenga que comprobar la operación, vean exactamente lo que se prometió.

## Qué cubre un buen acuerdo

- **Las partes** — los nombres registrados, las direcciones y los números identificativos del vendedor y del comprador, como un número de empresa, un número de IVA o un número EORI.
- **La mercancía** — qué es, cuántas unidades, el precio unitario y el total.
- **La entrega** — desde dónde sale la mercancía, adónde va y qué regla Incoterms se aplica, para que todos sepan quién paga cada etapa del trayecto y quién es responsable de ella.
- **El pago** — la moneda, el importe, cuándo vence y cómo se pagará, por ejemplo por transferencia bancaria o mediante una carta de crédito.
- **Las firmas** — la firma de ambas partes para mostrar que aceptan las condiciones.

## Dónde encajan los demás documentos

El acuerdo es el centro de un conjunto de documentos. Los presupuestos y las órdenes de compra conducen a él; las facturas, las listas de empaque, los certificados de origen y los conocimientos de embarque lo ejecutan. Universal Exports los guarda todos en un mismo proyecto, de modo que los mismos datos pasan de un documento al siguiente en lugar de volver a escribirse.

## Una advertencia

Universal Exports te ayuda a elaborar documentación clara y coherente. No constituye asesoramiento jurídico. En operaciones de alto valor, mercancías poco habituales o mercados que no conoces bien, conviene que una persona cualificada revise las condiciones.`,
  },
  {
    id: 'export-documents-explained',
    title: "Los documentos de exportación, explicados",
    summary: "Para qué sirve cada documento de un proyecto, en lenguaje sencillo.",
    group: "Lo básico",
    body: `Una exportación suele generar un pequeño montón de papeles. Cada documento responde a una pregunta distinta para una persona distinta: el comprador, el banco, el transportista o la aduana. Esto es para lo que sirve cada uno en Universal Exports.

## Antes de la venta

- **Estimación o presupuesto** — lo que el vendedor ofrece suministrar y a qué precio. Todavía no es un compromiso.
- **Orden de compra** — la solicitud formal de compra del comprador, que normalmente hace referencia al presupuesto.

## La venta y el pago

- **Factura** — la solicitud de pago del vendedor. En las exportaciones, también indica a la aduana qué es la mercancía y cuánto vale, por lo que las descripciones y los valores deben ser exactos.
- **Datos bancarios** — adónde debe ir el pago.
- **Carta de crédito** — el compromiso del banco del comprador de pagar al vendedor una vez presentados los documentos correctos. Protege a ambas partes: el vendedor sabe que un banco respalda el pago y el comprador sabe que el dinero solo se libera contra prueba del envío.
- **Recibo** — confirma que se ha recibido el pago.
- **Nota de crédito** — reduce o anula un importe ya facturado, por ejemplo tras una devolución o un error de precio.

## Cómo llega la mercancía

- **Datos del envío** — puertos, buque, fechas y la regla Incoterms del trayecto.
- **Lista de preparación** — indica al almacén qué debe reunir para el pedido.
- **Albarán de entrega** — viaja con la mercancía para que el destinatario pueda comprobar que ha llegado todo.
- **Certificado de origen** — indica el país donde se fabricó la mercancía. La aduana lo utiliza para decidir qué tipos arancelarios y acuerdos comerciales se aplican.
- **Conocimiento de embarque** — lo emite el transportista para el transporte marítimo. Sirve como recibo de la mercancía, como prueba del contrato de transporte y, en muchos casos, como título de propiedad: quien tenga el original puede reclamar la carga.

## Productos y aduanas

- **Productos** — la propia mercancía, con sus códigos de mercancía, precios e IVA.
- **Aranceles y aduanas** — los derechos y otras medidas que se aplican a cada producto.

Como todos los documentos de un proyecto se basan en los mismos datos, una corrección hecha en un sitio se refleja en los demás, lo que reduce las discrepancias que suelen retrasar los envíos.`,
  },
  {
    id: 'commodity-codes-and-tariffs',
    title: "Códigos de mercancía, aranceles e Incoterms",
    summary: "Los códigos y las reglas que utilizan las aduanas y los transportistas, y cómo los consulta la aplicación.",
    group: "Lo básico",
    body: `## Códigos de mercancía

Casi todo lo que se comercia internacionalmente se clasifica según el Sistema Armonizado, un sistema de numeración que mantiene la Organización Mundial de Aduanas y que utilizan las autoridades aduaneras de todo el mundo. Los seis primeros dígitos son comunes a nivel internacional. Cada país añade más dígitos para mayor detalle; el Reino Unido utiliza códigos más largos basados en esos mismos seis primeros.

El código importa porque determina qué derechos, impuestos, licencias y restricciones se aplican. Dos productos de aspecto similar pueden corresponder a códigos distintos y recibir un trato muy diferente en la frontera, así que merece la pena acertar.

## Aranceles

Un arancel es un impuesto que grava la mercancía cuando se importa. El tipo depende del código de mercancía, del origen de la mercancía y de si un acuerdo comercial entre los dos países ofrece un tipo más bajo. También pueden aplicarse el IVA de importación y otras medidas.

## Cómo los consulta la aplicación

Cuando introduces un código de mercancía para un producto, el comprobador de aranceles consulta al UK Trade Tariff Service, la base de datos arancelaria pública del Gobierno del Reino Unido, los tipos de derechos, el IVA y otras medidas de ese código. Tu navegador se comunica directamente con el servicio y envía solo el código y el país de origen de la mercancía, no el resto de tu proyecto. Como los datos corresponden al arancel del Reino Unido, el comprobador solo tiene sentido cuando una de las partes comerciales está en el Reino Unido.

Toma el resultado como un punto de partida útil, no como una resolución. Si tienes dudas sobre una clasificación, compruébala con el servicio oficial o con un asesor aduanero antes de enviar.

## Incoterms

Los Incoterms son un conjunto de reglas comerciales estándar publicadas por la Cámara de Comercio Internacional. Cada regla es un código corto, como EXW, FOB, CIF o DDP, que indica quién organiza y paga el transporte, el seguro y el despacho de aduanas, y en qué momento el riesgo pasa del vendedor al comprador. Indicar la regla, y el lugar al que se aplica, en los datos del envío evita largas discusiones posteriores sobre quién debería haber pagado qué.`,
  },
  {
    id: 'how-universal-exports-works',
    title: "Cómo funciona Universal Exports",
    summary: "Dónde se crean tus documentos, dónde se guardan los proyectos y qué archivos puedes llevarte.",
    group: "Cómo funciona",
    body: `Universal Exports es una aplicación web que genera un conjunto completo de documentos de exportación a partir de un solo proyecto. Tú introduces los datos una vez y cada documento los reutiliza.

## Proyectos

Un proyecto reúne todo lo relativo a una operación: tus datos, la otra parte, los productos, el envío, el pago y cada sección de los documentos. No necesitas cuenta para trabajar en proyectos: sin iniciar sesión, se guardan en este navegador. Si inicias sesión, se guardan en tu cuenta, para que puedas retomarlos en otro ordenador; lo que hayas preparado en este navegador pasa a tu cuenta la primera vez que inicies sesión. Ninguna de las dos opciones requiere número de empresa. Sin embargo, los acuerdos de exportación son para un importador o exportador del Reino Unido, así que antes de generar uno añades tu número de Companies House en tus datos; la aplicación lo busca para que puedas confirmar que la empresa es tuya.

Al terminar una sección, puedes bloquearla. Una sección bloqueada se muestra como un documento terminado, y la barra lateral indica qué secciones aún necesitan datos obligatorios.

## Dónde se crean los documentos

Los PDF, incluidos el acuerdo de exportación y cada documento individual, los genera tu navegador en tu propio ordenador. No se envían a ningún otro sitio para generarlos.

## Archivos que puedes llevarte

- **PDF** del acuerdo de exportación y de cada documento, antes y después de la firma.
- **Deal XML** — los datos del acuerdo como archivo estructurado que otros programas comerciales o aduaneros pueden leer.
- **Guardar en el ordenador** — todo el proyecto editable como archivo de copia de seguridad. Puedes volver a abrirlo más adelante para seguir editándolo y regenerar los documentos. No incluye tu firma, que solo figura en el PDF firmado.
- **Etiquetas para cajas** — una hoja imprimible de etiquetas QR para pegar en cada caja, cuando añades el código QR al acuerdo. Consulta el artículo sobre privacidad para saber qué abren esos códigos.

## Alojado por UNI SIM

Si prefieres conservar una copia del acuerdo terminado en línea, puedes almacenar el PDF en UNI·SIM vinculado a tu Universal ID. Almacenar acuerdos en línea es gratis con un Universal ID. Las cuentas gratuitas tienen un límite generoso; si alguna vez lo alcanzas, elimina un acuerdo que ya no necesites. Si necesitas más, dínoslo en unisim.co.uk/support.

## Proyecto de demostración

El proyecto de ejemplo muestra un conjunto de documentos totalmente completado. Solo existe en la aplicación y nunca se guarda en una cuenta, así que puedes explorarlo libremente.`,
  },
  {
    id: 'signing-and-counter-signing',
    title: "Firma y contrafirma",
    summary: "Cómo firmas tú, cómo firma la otra parte y cómo el paso por el teléfono se mantiene privado.",
    group: "Cómo funciona",
    body: `Un acuerdo de exportación se firma dos veces: una la firmas tú y otra la otra parte. Universal Exports gestiona ambas.

## Tu firma

Puedes dibujar tu firma con el ratón o con el dedo, subir una imagen de ella o pasar la firma a tu teléfono. También puedes añadir tu cargo, como Director, y un sello de empresa opcional. Una vez que confirmas, la aplicación crea una copia firmada del acuerdo con tu nombre, cargo, sello y firma en el bloque de firma.

## Firmar en el teléfono

Dibujar con el ratón resulta incómodo, así que en un ordenador la aplicación puede mostrar en su lugar un código QR.

1. Escanea el código con tu teléfono. El ordenador indica que el teléfono se ha conectado.
2. Escribe en tu teléfono el PIN de seis dígitos que aparece en la pantalla del ordenador.
3. Dibuja tu firma en el teléfono y envíala.
4. El ordenador comprueba el PIN y, solo si coincide, coloca la firma en el acuerdo.

La firma viaja entre los dos dispositivos como un mensaje en directo de un solo uso. No se guarda en ninguna base de datos por el camino. El PIN impide que alguien que solo haya visto el código QR introduzca su propia firma en tu acuerdo.

## La firma de la otra parte

Desde el panel de contrafirma se crea un enlace de firma para el proyecto. Puedes mostrarlo como código QR, copiarlo o enviarlo por correo electrónico. Si tu dirección de correo está verificada, la aplicación puede enviar la solicitud por ti, con tu dirección como dirección de respuesta; de lo contrario, abre un borrador en tu propio programa de correo.

La otra parte abre el enlace, debe abrir el documento antes de que se desbloquee el panel de firma y, a continuación, escribe su nombre y firma. La fecha se rellena automáticamente. Cada enlace solo puede usarse para firmar una vez. Tu panel comprueba cada pocos segundos si hay firma y muestra el nombre del firmante y la hora de la firma en cuanto llega. El documento que abre es el PDF del acuerdo más reciente que hayas generado o firmado para el proyecto; hasta que generes uno, el panel de firma sigue bloqueado.

## Qué es una firma electrónica y qué no es

Una firma dibujada y recogida de este modo deja constancia de que una persona identificada firmó en un momento concreto. No es una firma digital basada en certificado. Para la mayoría de la documentación comercial es suficiente, pero algunos bancos, autoridades o contratos tienen sus propias normas, así que compruébalo si tienes dudas.`,
  },
  {
    id: 'your-data-and-privacy',
    title: "Qué se almacena y quién puede verlo",
    summary: "Qué se guarda en tu cuenta, qué se queda en tu navegador y qué abre un enlace o un código QR.",
    group: "Privacidad y seguridad",
    body: `Universal Exports no es una aplicación que funcione solo en el dispositivo. La documentación comercial tiene que llegar a la otra parte de la operación, por lo que una parte se almacena en línea. Esto es exactamente lo que se almacena y quién puede acceder a ello.

## Guardado en tu cuenta

- Tus proyectos, incluidos los datos de cada documento.
- Los datos de tu empresa, tus contactos guardados y tu catálogo de productos.
- Tus datos bancarios, solo si marcas **Guardar los datos bancarios en mi cuenta** en Datos bancarios. La casilla empieza sin marcar; ya aparece marcada si guardaste datos bancarios en tu cuenta antes de que existiera esta opción. Desmárcala para guardarlos solo en este dispositivo y usa **Eliminarla de mi cuenta** para borrar la copia guardada allí.

Se almacenan en la base de datos de UNI·SIM vinculados a tu Universal ID. La base de datos solo permite que tu cuenta con sesión iniciada los lea o modifique. Todo viaja por conexiones cifradas, pero no con cifrado de extremo a extremo: los datos se conservan para que el servicio pueda devolvértelos, no bloqueados con una clave que solo tú poseas.

Sin iniciar sesión, todo lo de esta lista se guarda en este navegador de este ordenador y no se envía nada a UNI·SIM. La primera vez que inicies sesión aquí, pasa a tu cuenta.

## Guardado solo en tu navegador

Tu logotipo, tu elección de idioma, el último contacto que elegiste y, salvo que los guardes en tu cuenta, tus datos bancarios se recuerdan en este navegador, en este ordenador. No se guardan en tu cuenta.

Lo que hayas escrito sin guardar también se copia en este navegador, para poder ofrecértelo de nuevo si la página se cierra. La copia se borra cuando guardas o descartas el trabajo, cuando cierras sesión o a los 30 días.

## Los acuerdos que generas

El PDF de un acuerdo se crea en tu navegador y se queda ahí, salvo que lo compartas. Solo se guarda una copia en línea (el PDF y los datos que contiene) en dos casos:

- **Marcas Añadir un código QR que abre una copia en línea** antes de generar o firmar. La casilla empieza sin marcar.
- **Creas un enlace de contrafirma,** porque la otra parte tiene que poder abrir el acuerdo. En ese momento se guarda la copia que tienes en pantalla. Mientras el enlace espera una firma, también se guarda cada nueva versión que generes o firmes, para que la otra parte abra siempre la más reciente.

## Enlaces y códigos QR

- **El código QR de un acuerdo, y el de las etiquetas para cajas,** solo aparece si marcaste Añadir un código QR. Abre una copia en línea de solo lectura de ese acuerdo, incluido el PDF. Cualquiera que tenga el enlace o pueda escanear el código puede verla; no hace falta iniciar sesión. Esa es la idea, para que un comprador o un funcionario de aduanas pueda comprobar la documentación, pero también significa que solo debes compartir esos códigos con personas que deban ver la operación. El enlace es un código aleatorio largo que no se puede adivinar. La copia en línea solo puede crearse cuando has iniciado sesión; sin ella, el acuerdo se genera sin código QR y las etiquetas para cajas se marcan como vista previa.
- **Un enlace de contrafirma** permite a quien lo tenga abrir la solicitud y firmarla una vez, y después consultar quién la firmó. Envíalo solo a la persona que deba firmar. También abre el PDF del acuerdo más reciente del proyecto. Al eliminar un proyecto se eliminan sus copias en línea y sus enlaces de contrafirma, por lo que sus códigos QR y enlaces de firma dejan de funcionar.
- **El paso de la firma por el teléfono** no se almacena en absoluto; consulta el artículo sobre la firma.

## Pruebas de la firma

Cuando la otra parte abre el acuerdo desde un enlace de contrafirma, y de nuevo cuando lo firma, el servidor de UNI·SIM registra:

- la hora;
- su dirección IP;
- su navegador, como el texto «user-agent» que envía (el navegador, el sistema operativo y sus versiones);
- su país, que Cloudflare deduce de la dirección IP. No se registra ninguna ubicación precisa y nunca se pide la ubicación del dispositivo.

También registra la huella SHA-256 del documento que abrió y de la copia firmada. Son las pruebas en las que se apoya una firma electrónica, y se informa a la otra parte antes de firmar. Solo se os muestran a vosotros dos: en tu panel de contrafirma, a quien tenga el enlace de firma y en la página de auditoría añadida a la copia firmada. Nunca aparecen en la página pública para comprobar una copia firmada. No se registra nada parecido cuando firmas tu propia copia.

Las pruebas de la firma y la copia firmada se conservan 7 años después de la firma y luego se eliminan. Si eliminas el proyecto o tu cuenta, se eliminan antes.

## Servicios con los que se comunica la aplicación

- **UK Trade Tariff Service**: cuando consultas un código de mercancía, el código y el país de origen se envían allí. Cuando buscas un código, también se envían las palabras que escribes.
- **Consulta en Companies House** — cuando buscas tu número de empresa en tus datos, se comprueba a través del servidor de UNI·SIM.
- **Correo electrónico** — si pides a la aplicación que envíe una solicitud de firma, la dirección del destinatario, su nombre y el enlace de firma se transmiten al proveedor de correo de UNI·SIM para entregarla.

## Copias alojadas

Si almacenas un acuerdo con «Alojado por UNI SIM», el PDF se conserva en un almacenamiento privado vinculado a tu Universal ID. Al eliminarlo se borra el archivo.`,
  },
]

export default articles
