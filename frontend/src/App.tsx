import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import { Loading } from './components/ui'
import About from './pages/About'
import Catalog from './pages/Catalog'
import Home from './pages/Home'
import MedicineDetail from './pages/MedicineDetail'
import NotFound from './pages/NotFound'
import Pharmacies from './pages/Pharmacies'
import RequestPage from './pages/RequestPage'
import Students from './pages/Students'
import AdminLayout, { RequireAdmin } from './pages/admin/AdminLayout'
import Login from './pages/admin/Login'
import { ADMIN_SEGMENT } from './lib/adminPath'

// Админка грузится отдельным чанком — пациентам она не нужна
const AdminRequests = lazy(() => import('./pages/admin/AdminRequests'))
const AdminMedicines = lazy(() => import('./pages/admin/AdminMedicines'))
const AdminPharmacies = lazy(() => import('./pages/admin/AdminPharmacies'))
const AdminAvailability = lazy(() => import('./pages/admin/AdminAvailability'))
const AdminStudents = lazy(() => import('./pages/admin/AdminStudents'))

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="catalog" element={<Catalog />} />
          <Route path="medicines/:id" element={<MedicineDetail />} />
          <Route path="request" element={<RequestPage />} />
          <Route path="pharmacies" element={<Pharmacies />} />
          <Route path="about" element={<About />} />
          <Route path="students" element={<Students />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        <Route path={`${ADMIN_SEGMENT}/login`} element={<Login />} />
        <Route
          path={ADMIN_SEGMENT}
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<Navigate to="requests" replace />} />
          <Route path="requests" element={<AdminRequests />} />
          <Route path="medicines" element={<AdminMedicines />} />
          <Route path="pharmacies" element={<AdminPharmacies />} />
          <Route path="availability" element={<AdminAvailability />} />
          <Route path="students" element={<AdminStudents />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
