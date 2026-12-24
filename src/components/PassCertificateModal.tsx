import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Award, Printer, X, ShieldCheck } from 'lucide-react';
import { MathText, isRtlText } from './MathText';
import type { ExamResult } from '../types';

interface PassCertificateModalProps {
  result: ExamResult;
  onClose: () => void;
}

export const PassCertificateModal: React.FC<PassCertificateModalProps> = ({
  result,
  onClose
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const verificationCode = useMemo(() => {
    const base = `${result.testId}-${result.studentRollNo}-${result.submittedAt}`;
    let hash = 2166136261;
    for (let i = 0; i < base.length; i++) {
      hash ^= base.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `NIMS-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
  }, [result.testId, result.studentRollNo, result.submittedAt]);

  const issuedDate = useMemo(
    () =>
      new Date(result.submittedAt || Date.now()).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      }),
    [result.submittedAt]
  );

  useEffect(() => {
    document.body.classList.add('nims-printing-modal');
    return () => {
      document.body.classList.remove('nims-printing-modal');
    };
  }, []);

  useEffect(() => {
    const verifyPayload = [
      'NIMS EXAM VERIFICATION',
      `Code: ${verificationCode}`,
      `Student: ${result.studentName}`,
      `Roll No: ${result.studentRollNo}`,
      result.studentClass ? `Class: ${result.studentClass}` : '',
      `Test: ${result.testId}`,
      `Subject: ${result.topic}`,
      `Score: ${result.percentage}% (${result.correctAnswers}/${result.totalQuestions})`,
      `Status: ${result.passed ? 'PASSED' : 'FAILED'}`,
      `Issued: ${issuedDate}`
    ]
      .filter(Boolean)
      .join('\n');

    QRCode.toDataURL(verifyPayload, {
      width: 160,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' }
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [verificationCode, result, issuedDate]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 nims-print-modal-root">
      <div className="max-w-4xl mx-auto bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden nims-print-sheet">
        {/* Toolbar */}
        <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between gap-3 nims-print-hide-in-modal">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-bold">Official Pass Certificate</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                try {
                  window.print();
                } catch {
                  // Ignore print errors in restricted contexts
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Certificate Frame */}
        <div className="p-4 sm:p-8 bg-white">
          <div className="border-[6px] border-double border-indigo-900 rounded-lg p-6 sm:p-10 text-center space-y-6 relative overflow-hidden bg-gradient-to-b from-slate-50/70 via-white to-amber-50/30">
            <div className="flex flex-col items-center space-y-2">
              <img
                src="/assets/nims-logo.png"
                alt="NIMS Logo"
                className="h-16 w-auto object-contain"
              />
              <h1 className="text-lg sm:text-2xl font-extrabold tracking-wide text-indigo-950 uppercase">
                NIMS (Nimble Institute of Modern Studies)
              </h1>
              <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-amber-700">
                Certificate of Achievement
              </p>
            </div>

            <div className="space-y-3 py-2">
              <p className="text-xs sm:text-sm text-slate-600 italic">
                This is to certify that
              </p>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 border-b-2 border-amber-500/70 inline-block px-6 pb-1.5">
                {result.studentName}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Roll No:{' '}
                <strong className="font-mono text-indigo-900">{result.studentRollNo}</strong>
                {result.studentClass ? (
                  <>
                    {' '}· Class: <strong className="text-slate-900">{result.studentClass}</strong>
                  </>
                ) : null}
              </p>
              <p className="text-sm sm:text-base text-slate-700 max-w-2xl mx-auto leading-relaxed pt-2">
                has successfully passed the proctored online assessment in{' '}
                <strong
                  className={`text-indigo-950 ${
                    isRtlText(result.topic) ? 'font-urdu text-lg' : ''
                  }`}
                >
                  <MathText text={result.topic} />
                </strong>{' '}
                (<span className="font-mono text-xs font-bold">{result.testId}</span>) with an
                outstanding score of{' '}
                <strong className="font-mono text-emerald-700 text-lg">
                  {result.percentage}%
                </strong>{' '}
                ({result.correctAnswers}/{result.totalQuestions} correct, passing threshold{' '}
                {result.passingPercentage || 80}%).
              </p>
            </div>

            <div className="grid grid-cols-3 items-end gap-4 pt-8 border-t border-slate-200/80">
              <div className="text-left space-y-1">
                <div className="border-b border-slate-400 w-32 sm:w-44 h-6" />
                <p className="text-[11px] font-bold text-slate-700 uppercase">
                  Controller of Exams
                </p>
                <p className="text-[10px] text-slate-500">Issued: {issuedDate}</p>
              </div>

              <div className="flex flex-col items-center space-y-1">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Certificate Verification QR"
                    className="w-20 h-20 sm:w-24 sm:h-24 border border-slate-300 rounded-md p-1 bg-white"
                  />
                ) : (
                  <div className="w-20 h-20 border border-slate-200 rounded-md bg-slate-50" />
                )}
                <div className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-indigo-900">
                  <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  <span>{verificationCode}</span>
                </div>
              </div>

              <div className="text-right space-y-1 flex flex-col items-end">
                <div className="border-b border-slate-400 w-32 sm:w-44 h-6" />
                <p className="text-[11px] font-bold text-slate-700 uppercase">
                  Principal / HOD
                </p>
                <p className="text-[10px] text-slate-500">NIMS Exam Portal</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
