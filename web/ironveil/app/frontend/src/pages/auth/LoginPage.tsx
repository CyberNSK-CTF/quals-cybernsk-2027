import { LoginForm } from '@/features/auth';
import { useDocumentTitle } from '@/shared/hooks';
import { AuthLayout } from '@/widgets/auth-layout';

export default function LoginPage() {
  useDocumentTitle('Вход');
  return (
    <AuthLayout>
      <LoginForm />
    </AuthLayout>
  );
}
