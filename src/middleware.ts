// middleware.ts
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

type UserRole = 'SUPER ADMIN' | 'ADMIN' | 'GARCON' | 'CAIXA' | 'COZINHA' | 'BAR' | 'ECONOMATO'

// Permissões específicas (ordem importa: mais específicas primeiro)
const routePermissions: Record<string, UserRole[]> = {
  '/dashboard/caixa': ['SUPER ADMIN', 'ADMIN', 'CAIXA'],
  '/dashboard/bar': ['SUPER ADMIN', 'ADMIN', 'BAR'],
  '/dashboard/cozinha': ['SUPER ADMIN', 'ADMIN', 'COZINHA'],
  '/dashboard/stock': ['SUPER ADMIN', 'ADMIN', 'ECONOMATO'],
  '/dashboard/compra': ['SUPER ADMIN', 'ADMIN'],
  '/dashboard/igredient': ['SUPER ADMIN', 'ADMIN'],
  '/dashboard/products': ['SUPER ADMIN', 'ADMIN'],
  '/dashboard/settings': ['SUPER ADMIN'], // Apenas Super Admin apaga Org/mexe licença
  '/dashboard/mesa': ['SUPER ADMIN', 'ADMIN', 'GARCON','CAIXA'],
  '/dashboard/users': ['SUPER ADMIN', 'ADMIN'],
  '/dashboard/economato': ['SUPER ADMIN', 'ADMIN', 'ECONOMATO', 'COZINHA', 'BAR', 'GARCON', 'CAIXA'],
  '/dashboard/advanced': ['SUPER ADMIN'], // Dash avançado financeiro apenas Super Admin

  // Geral por último
  '/dashboard': ['SUPER ADMIN', 'ADMIN', 'GARCON', 'CAIXA', 'COZINHA', 'BAR', 'ECONOMATO'],
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  const token = request.cookies.get('@servFixe.token')?.value
  const userRole = request.cookies.get('@servFixe.role')?.value?.toUpperCase() as UserRole | undefined

  // 🔐 Só protege rotas do dashboard
  const isDashboardRoute = pathname.startsWith('/dashboard')

  // 🔑 Rotas de autenticação
  const isAuthRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/activate')

  console.log('🔎 Middleware:', {
    pathname,
    isDashboardRoute,
    hasToken: !!token,
    userRole,
  })

  // 🚫 Se tentar acessar dashboard sem login
  if (isDashboardRoute && !token) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('from', pathname)
    return NextResponse.redirect(loginUrl)
  }

  // 🔄 Se já estiver logado e tentar ir para login
  if (isAuthRoute && token) {
    const destination = userRole === 'CAIXA' ? '/dashboard/caixa' : userRole === 'BAR' ? '/dashboard/bar' : '/dashboard'
    return NextResponse.redirect(new URL(destination, request.url))
  }

  // O início do painel do Caixa é sempre a tela do caixa.
  // As outras rotas continuam navegáveis conforme as permissões do role.
  if (pathname === '/dashboard' && userRole === 'CAIXA') {
    return NextResponse.redirect(new URL('/dashboard/caixa', request.url))
  }

  if (isDashboardRoute && userRole === 'BAR' && pathname !== '/dashboard/bar' && !pathname.startsWith('/dashboard/bar/')) {
    return NextResponse.redirect(new URL('/dashboard/bar', request.url))
  }

  // Fine-grained access is loaded from the backend; role cookies are not authoritative.
  // 🔓 Tudo que não for dashboard é público
  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
