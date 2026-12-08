import { Link } from 'react-router-dom';
import { LegalContact } from '../components/LegalContact';

export function Privacy() {
  return <article className="shop-page legal-document">
    <h1 className="shop-title">Aviso de privacidad</h1>
    <p>Te explicamos qué datos usamos, para qué los necesitamos y cómo puedes pedir cambios.</p>
    <h2 className="text-xl font-bold">Tu cuenta</h2>
    <p>Si tienes una cuenta, usamos tu nombre, correo y datos de acceso para identificarte y proteger tu cuenta. Usamos cookies para mantener tu sesión abierta y registramos información básica de las visitas para proteger el sitio y resolver fallas.</p>
    <h2 className="text-xl font-bold">Tu carrito</h2>
    <p>Tu navegador recuerda los productos, las opciones y las cantidades que elegiste. Puedes vaciar el carrito cuando quieras.</p>
    <h2 className="text-xl font-bold">Contacto y cotizaciones</h2>
    <p>Si usas el formulario, preparamos un mensaje con tu nombre, tu consulta y tu correo si lo agregas. Si pides una cotización, preparamos un mensaje con los artículos, las cantidades, los enlaces a las fotos y el total estimado. Al abrir WhatsApp puedes revisar el mensaje y decidir si lo envías. El sitio no guarda el mensaje como pedido.</p>
    <p>WhatsApp aplica su propio aviso de privacidad. Si se carga el mapa en Contacto, Google puede recibir información básica de tu visita.</p>
    <h2 className="text-xl font-bold">Tus derechos</h2>
    <p>Puedes pedir que te mostremos, corrijamos o eliminemos tus datos. También puedes pedir que dejemos de usarlos o retirar tu permiso cuando corresponda. Escríbenos con tu solicitud y dinos cómo podemos responderte. Evita enviar documentos de identidad en el primer mensaje.</p>
    <LegalContact />
    <Link className="shop-link" to="/terms">Ver términos de la cotización</Link>
  </article>;
}
