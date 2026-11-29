import { Route, Routes } from 'react-router-dom';
import { StageZeroLayout } from '@/app/layout/StageZeroLayout';
import { NotFoundPage } from '@/app/routes/NotFoundPage';
import { StageZeroPage } from '@/app/routes/StageZeroPage';

export function AppRoutes() {
  return (
    <StageZeroLayout>
      <Routes>
        <Route path="/" element={<StageZeroPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </StageZeroLayout>
  );
}
