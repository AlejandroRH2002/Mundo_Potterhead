import { Link } from 'react-router-dom';
import { LegalContact } from '../components/LegalContact';

// REVISAR CON ASESOR LEGAL
export function Privacy() {
  return <article className="shop-page legal-document">
    <h1 className="shop-title">Aviso de privacidad</h1>
    <p>Conoce qué datos usa Mundo Potterhead para operar el catálogo y cómo ejercer tus derechos.</p>
    <h2 className="text-xl font-bold">Cuenta y acceso</h2>
    <p>Para las cuentas habilitadas, el servidor guarda nombre, correo, rol y un hash de la contraseña; no guarda la contraseña en texto legible. Estos datos permiten identificarte y controlar el acceso. La contraseña se transmite al servidor al iniciar sesión o registrar una cuenta.</p>
    <p>La sesión utiliza una cookie técnica HttpOnly y un identificador protegido en el servidor. Cerrar sesión revoca el acceso. Los controles de intentos usan un identificador derivado de la dirección IP; los registros técnicos incluyen ruta, estado y duración, sin cuerpos de mensajes, contraseñas ni cookies.</p>
    <h2 className="text-xl font-bold">Preferencias de este navegador</h2>
    <p>El carrito guarda identificadores de productos y cantidades en el almacenamiento local del navegador. Puedes vaciarlo desde el carrito o borrar los datos del sitio. No se registra una compra por añadir productos.</p>
    <h2 className="text-xl font-bold">WhatsApp</h2>
    <p>El formulario de contacto prepara un mensaje con el nombre, correo opcional, motivo y consulta que introduzcas. Esos campos no se guardan en el sitio; al continuar se incluyen en el enlace a WhatsApp y tú decides enviar el mensaje.</p>
    <p>Al pulsar enviar, se abre WhatsApp con un mensaje de productos, cantidades y total. Tú decides enviarlo. El sitio no guarda ese mensaje como pedido; su envío y la conversación posterior se gestionan fuera del sitio mediante WhatsApp/Meta, conforme a sus condiciones y privacidad.</p>
    <h2 className="text-xl font-bold">Tus derechos sobre los datos personales</h2>
    <p>Puedes solicitar acceso, rectificación, cancelación u oposición al tratamiento de tus datos, o revocar tu consentimiento cuando corresponda. Usa el canal de atención, indica el derecho que quieres ejercer y facilita un medio para recibir respuesta. Evita adjuntar documentos de identidad en el primer mensaje.</p>
    <LegalContact />
    <p>Al abrir la página de contacto, Google puede recibir datos técnicos de la visita al cargarse el mapa, conforme a sus propias políticas de privacidad.</p>
    <Link className="shop-link" to="/terms">Ver términos de la cotización</Link>
  </article>;
}
