import { useState } from 'react';
import { ChevronDown, ExternalLink, HelpCircle, MessageCircleWarning } from 'lucide-react';
import { INCORPORACION_FORM_URL } from '../utils/text';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  link?: {
    label: string;
    href: string;
    external?: boolean;
  };
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'padron-nacional',
    question: '¿Qué es el Padrón Nacional Único?',
    answer:
      'Es el registro oficial donde se encuentran todas las personas militantes y adherentes que participan en el Frente Estudiantil a lo largo del país. Permite mantener organizada la militancia y asegurar la correcta participación en las instancias orgánicas.',
  },
  {
    id: 'formulario-ingreso',
    question: '¿Qué es el Formulario Único de Ingreso?',
    answer:
      'Es el formulario oficial que debes completar para solicitar tu incorporación al Padrón Nacional Único. Una vez enviado, la Secretaría General revisa tu información para integrarte al registro.',
    link: {
      label: 'Abrir Formulario Único de Ingreso',
      href: INCORPORACION_FORM_URL,
      external: true,
    },
  },
  {
    id: 'voto-politico',
    question: '¿Qué es el voto político?',
    answer:
      'Es el espacio en el que estás habilitade para votar en las elecciones del Frente Amplio. Tener tu voto político en el Frente Estudiantil te permite votar por la Directiva Nacional, el Comité Central y las duplas regionales. Tu voto político se establece según tu región electoral.',
  },
  {
    id: 'secundarios-voto',
    question: 'Si soy estudiante secundario/a, ¿tengo voto político?',
    answer:
      'Solo si eres mayor de edad y cuentas con tu firma ante el Servel. Por defecto, tu voto político queda asignado en la comuna donde votas. Si necesitas cambiarlo al Frente Estudiantil, puedes hacerlo enviando un correo a la DNE con tu certificado de militancia adjunto, siguiendo los pasos que indica esta web.',
  },
  {
    id: 'manejo-datos',
    question: '¿Quién maneja mis datos?',
    answer:
      'Tus datos son resguardados exclusivamente por las coordinaciones basales, las mesas regionales y la Directiva Nacional. Su uso está estrictamente restringido a fines orgánicos y se comparte únicamente a través de la cadena oficial de correos del Frente Estudiantil.',
  },
  {
    id: 'corregir-datos',
    question: '¿Cómo puedo corregir mis datos?',
    answer:
      'Puedes actualizar tus datos directamente desde el formulario de corrección de esta plataforma (tras consultar tu RUT) o solicitando la corrección a tu encargade orgánico.',
  },
];

export function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0].id);

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="preguntas-frecuentes"
      aria-labelledby="faq-heading"
      className="border-t border-[#E5D9DF] bg-[#F6F0F3]"
    >
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        {/* Highlighted callout: error / organic contact */}
        <div className="rounded-2xl border border-[#DFB3C2] bg-[#FAF0F3] p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#7A1B3C] text-white flex items-center justify-center shrink-0">
              <MessageCircleWarning className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#361128]">
                ¿Ocurrió un error? Escríbele a tu encargade orgánico.
              </h2>
              <p className="text-xs sm:text-sm text-[#614E59] leading-relaxed">
                Si tus datos no coinciden, no apareces en el padrón o tienes dudas con tu voto
                político, contáctate directamente con tu encargade orgánico.
              </p>
            </div>
          </div>
        </div>

        {/* FAQ Accordion */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#7A1B3C] shrink-0" />
            <h2
              id="faq-heading"
              className="font-display text-xl sm:text-2xl font-bold text-[#1D0E18]"
            >
              Preguntas frecuentes
            </h2>
          </div>

          <div className="bg-white border border-[#E5D9DF] rounded-2xl divide-y divide-[#F0E7EC] overflow-hidden">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${item.id}`}
                    onClick={() => toggleItem(item.id)}
                    className="w-full px-5 sm:px-6 py-4 min-h-[56px] flex items-center justify-between gap-4 text-left hover:bg-[#FAF7F9] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7A1B3C]"
                  >
                    <span className="font-display text-sm sm:text-base font-semibold text-[#230B1A]">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#7A1B3C] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div
                      id={`faq-panel-${item.id}`}
                      className="px-5 sm:px-6 pb-5 pt-0.5 text-sm text-[#4F3B47] leading-relaxed space-y-2.5"
                    >
                      <p>{item.answer}</p>
                      {item.link && (
                        <a
                          href={item.link.href}
                          target={item.link.external ? '_blank' : undefined}
                          rel={item.link.external ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7A1B3C] hover:text-[#5E142E] underline underline-offset-2"
                        >
                          {item.link.label}
                          {item.link.external && <ExternalLink className="w-3.5 h-3.5" />}
                        </a>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
