import { RegisterForm } from '@/features/auth';
import { useDocumentTitle } from '@/shared/hooks';
import { AuthLayout } from '@/widgets/auth-layout';

export default function RegisterPage() {
  useDocumentTitle('Регистрация');
  return (
    <AuthLayout>
      <RegisterForm />
    </AuthLayout>
  );
}
