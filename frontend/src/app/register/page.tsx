'use client';

import React, { Suspense } from 'react';
import { RegistrationWizard } from '@/components/RegistrationWizard';

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF8F8] text-sm font-bold text-[#475569]">
          Memuat formulir registrasi Garuda Cerdas...
        </div>
      }
    >
      <RegistrationWizard />
    </Suspense>
  );
}
