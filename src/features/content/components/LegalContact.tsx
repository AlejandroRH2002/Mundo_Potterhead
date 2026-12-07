import { Link } from 'react-router-dom';

export function LegalContact() {
  const name = import.meta.env.VITE_LEGAL_NAME?.trim();
  const email = import.meta.env.VITE_LEGAL_EMAIL?.trim();
  const validEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  return <section className="shop-panel legal-contact" aria-labelledby="contacto-legal">
    <h2 id="contacto-legal" className="text-xl font-bold">Atención y contacto</h2>
    <p>{name || 'Mundo Potterhead'}</p>
    {validEmail && <p><a className="shop-link" href={'mailto:' + email}>{email}</a></p>}
    <Link className="shop-link" to="/contact">Ver canales de atención</Link>
  </section>;
}
