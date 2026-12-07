import { Link } from 'react-router-dom';
import { LegalContact } from '../components/LegalContact';

export function Terms() {
  return <article className="shop-page legal-document">
    <h1 className="shop-title">Términos de la cotización</h1>
    <p>Elige tus productos y consulta el precio final, la disponibilidad y la entrega por WhatsApp antes de confirmar tu pedido.</p>
    <h2 className="text-xl font-bold">Cómo pedir una cotización</h2>
    <p>Agrega los productos al carrito y abre WhatsApp para enviar tu selección. El carrito no reserva productos y el sitio no realiza cobros.</p>
    <h2 className="text-xl font-bold">Precio, disponibilidad y entrega</h2>
    <p>Los precios están en pesos mexicanos (MXN). El total del carrito es aproximado y no incluye envío. Si cambia algún precio antes de abrir WhatsApp, revisa el nuevo total antes de continuar.</p>
    <p>Por WhatsApp te confirmamos qué productos están disponibles, qué ofertas aplican, cuánto pagarías y cómo recibirías tu pedido. Las fotos son de referencia. Puedes confirmar los detalles del producto antes de aceptar la cotización.</p>
    <h2 className="text-xl font-bold">Cancelaciones, cambios y devoluciones</h2>
    <p>Antes de confirmar tu pedido, pregunta por los plazos y pasos para cancelar, cambiar o devolver un producto. Si ya hiciste un pedido, escríbenos e indica la referencia de tu conversación. Tus derechos como consumidor siguen vigentes.</p>
    <LegalContact />
    <Link className="shop-link" to="/privacy">Consultar el aviso de privacidad</Link>
  </article>;
}
