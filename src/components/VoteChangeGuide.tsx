import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  Send,
} from 'lucide-react';
import { buildVoteChangeEmailTemplate, FE_EMAIL, normalizeUpperNoAccents } from '../utils/text';
import { submitVoteChangeIntent } from '../services/padronService';

interface VoteChangeGuideProps {
  rutFormateado: string;
  nombreInicial: string;
  mailInicial?: string;
  casaEstudiosInicial?: string;
  regionInicial?: string;
  enPadron: boolean;
  estadoPrevioVoto: string;
}

export function VoteChangeGuide({
  rutFormateado,
  nombreInicial,
  mailInicial = '',
  casaEstudiosInicial = '',
  regionInicial = '',
  enPadron,
  estadoPrevioVoto,
}: VoteChangeGuideProps) {
  const [nombre, setNombre] = useState(nombreInicial);
  const [mail, setMail] = useState(mailInicial);
  const [casaEstudios, setCasaEstudios] = useState(casaEstudiosInicial);
  const [region, setRegion] = useState(regionInicial);
  const [certificadoConfirmado, setCertificadoConfirmado] = useState(false);
  const [copiedField, setCopiedField] = useState<'email' | 'subject' | 'body' | 'all' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [folio, setFolio] = useState<string | null>(null);
  const [error, setError] = useState('');

  const template = buildVoteChangeEmailTemplate({
    nombre,
    rut: rutFormateado,
    casaEstudios,
    region,
    mail,
    estadoPrevio: estadoPrevioVoto,
  });

  const handleCopy = async (kind: 'email' | 'subject' | 'body' | 'all', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(kind);
      window.setTimeout(() => setCopiedField(null), 2200);
    } catch {
      setCopiedField(null);
    }
  };

  const handleRegisterIntent = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!rutFormateado.trim()) {
      setError('Primero consulta tu RUT en el paso 1 para asociar tu solicitud.');
      return;
    }
    if (normalizeUpperNoAccents(nombre).length < 2) {
      setError('Ingresa tu nombre completo antes de registrar el inicio del trámite.');
      return;
    }
    setSubmitting(true);
    try {
      const id = await submitVoteChangeIntent({
        rut: rutFormateado,
        nombreCompleto: nombre,
        mail,
        casaEstudios,
        region,
        enPadron,
        estadoPrevioVoto,
        certificadoConfirmado,
      });
      setFolio(id);
    } catch (err) {
      setError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos guardar el aviso. Intenta nuevamente en unos segundos.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="guia-cambio" className="space-y-6 pt-2">
      <div className="rounded-xl border border-[#DFB3C2] bg-[#FAF0F3] p-4 sm:p-5 flex gap-3.5 items-start">
        <AlertTriangle className="w-5 h-5 text-[#7A1B3C] shrink-0 mt-0.5" />
        <div className="space-y-1 text-sm leading-relaxed text-[#361128]">
          <p className="font-semibold text-[#7A1B3C]">
            Requisito indispensable antes de enviar el correo
          </p>
          <p>
            Debes adjuntar el <strong>certificado de militancia ya confirmado</strong>.{' '}
            No basta con haberlo solicitado: la solicitud no podrá procesarse si el certificado
            aún se encuentra en trámite.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#614E59]">Destinatario oficial</p>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5D9DF] bg-[#FAF7F9] px-4 py-3">
          <span className="font-mono text-sm sm:text-base font-medium text-[#361128] break-all">
            {FE_EMAIL}
          </span>
          <button
            type="button"
            onClick={() => handleCopy('email', FE_EMAIL)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border border-[#E5D9DF] bg-white text-xs font-semibold text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedField === 'email' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#166534]" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copiar correo
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="vc-nombre" className="text-xs font-medium text-[#614E59]">
            Tu nombre para la plantilla
          </label>
          <input
            id="vc-nombre"
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre y apellidos"
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="vc-mail" className="text-xs font-medium text-[#614E59]">
            Correo de contacto
          </label>
          <input
            id="vc-mail"
            type="email"
            value={mail}
            onChange={(e) => setMail(e.target.value)}
            placeholder="tu@correo.cl"
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="vc-casa" className="text-xs font-medium text-[#614E59]">
            Casa de estudios
          </label>
          <input
            id="vc-casa"
            type="text"
            value={casaEstudios}
            onChange={(e) => setCasaEstudios(e.target.value)}
            placeholder="Universidad, IP, CFT o Liceo"
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="vc-region" className="text-xs font-medium text-[#614E59]">
            Región
          </label>
          <input
            id="vc-region"
            type="text"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="Ej. Valparaíso"
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E5D9DF] bg-white text-sm text-[#1D0E18] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A1B3C]"
          />
        </div>
      </div>

      <div className="rounded-xl border border-[#E5D9DF] bg-[#FAF7F9] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5D9DF] flex flex-wrap items-center justify-between gap-2 bg-white">
          <span className="text-xs font-semibold text-[#361128]">
            Plantilla de correo prellenada
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('subject', template.subject)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-xs font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
            >
              {copiedField === 'subject' ? <Check className="w-3.5 h-3.5 text-[#166534]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedField === 'subject' ? 'Asunto copiado' : 'Copiar asunto'}
            </button>
            <button
              type="button"
              onClick={() =>
                handleCopy('all', `Para: ${template.to}\nAsunto: ${template.subject}\n\n${template.body}`)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#E5D9DF] bg-[#FAF7F9] text-xs font-medium text-[#361128] hover:bg-[#F3ECF0] transition-colors cursor-pointer"
            >
              {copiedField === 'all' ? <Check className="w-3.5 h-3.5 text-[#166534]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedField === 'all' ? 'Plantilla copiada' : 'Copiar todo'}
            </button>
          </div>
        </div>
        <div className="p-4 space-y-3 text-sm">
          <div>
            <span className="text-xs font-semibold text-[#614E59] block mb-0.5">Asunto</span>
            <p className="font-medium text-[#1D0E18]">{template.subject}</p>
          </div>
          <div className="border-t border-[#E5D9DF] pt-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-semibold text-[#614E59]">Cuerpo del mensaje</span>
              <button
                type="button"
                onClick={() => handleCopy('body', template.body)}
                className="text-xs font-medium text-[#7A1B3C] hover:underline cursor-pointer"
              >
                {copiedField === 'body' ? 'Cuerpo copiado' : 'Copiar solo cuerpo'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-sm text-[#361128] leading-relaxed bg-white border border-[#E5D9DF] rounded-lg p-3.5">
              {template.body}
            </pre>
          </div>
        </div>
        <div className="px-4 py-3 bg-white border-t border-[#E5D9DF] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[#614E59]">
            Recuerda adjuntar el PDF antes de presionar enviar.
          </span>
          <a
            href={template.mailtoUrl}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#4C1736] text-white text-sm font-medium hover:bg-[#361128] transition-colors whitespace-nowrap"
          >
            <Mail className="w-4 h-4" />
            Abrir en mi correo
          </a>
        </div>
      </div>

      <form
        onSubmit={handleRegisterIntent}
        className="rounded-xl border border-[#E5D9DF] bg-white p-4 sm:p-5 space-y-4"
      >
        <div>
          <h4 className="font-display text-base font-semibold text-[#1D0E18]">
            Avisa a Secretaría General que iniciaste el trámite
          </h4>
          <p className="text-sm text-[#614E59] mt-0.5">
            Al marcar esta opción quedarás visible en la bandeja de seguimiento de «Cambia tu voto político» para confirmar tu incorporación.
          </p>
        </div>

        {folio ? (
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#166534] shrink-0 mt-0.5" />
            <div className="text-sm text-[#14532D] space-y-1">
              <p className="font-semibold">Solicitud registrada para seguimiento</p>
              <p>
                Secretaría General ya puede ver tu solicitud de cambio de voto político. Folio de referencia:{' '}
                <span className="font-mono font-semibold">{folio}</span>
              </p>
            </div>
          </div>
        ) : (
          <>
            <label className="flex items-start gap-3 cursor-pointer text-sm text-[#361128] min-h-[44px] py-1">
              <input
                type="checkbox"
                checked={certificadoConfirmado}
                onChange={(e) => setCertificadoConfirmado(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#7A1B3C] rounded cursor-pointer"
              />
              <span>
                Confirmo que ya cuento con mi <strong>certificado de militancia confirmado</strong> (o lo adjuntaré al enviar el correo).
              </span>
            </label>

            {error && (
              <p className="text-sm font-medium text-[#7A1B3C] bg-[#FAF0F3] border border-[#DFB3C2] rounded-xl px-4 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-xl bg-[#7A1B3C] text-white text-sm font-semibold hover:bg-[#5E142E] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Registrando aviso…' : 'Marcar que inicié mi cambio de voto político'}
            </button>
          </>
        )}
      </form>
    </div>
  );
}
