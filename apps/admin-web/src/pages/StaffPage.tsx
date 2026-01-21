import React from 'react';
import AdminLayout from '../components/layout/AdminLayout';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import PageHeader from '../components/ui/PageHeader';

const StaffPage = () => {
  return (
    <AdminLayout
      title="Xodimlar"
      actions={<Button size="sm">Yangi xodim</Button>}
    >
      <PageHeader
        title="Xodimlar"
        description="Xodimlar ro'yxati va rollarini boshqarish."
      />
      <Card>
        <div
          style={{
            minHeight: '220px',
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <EmptyState
            title="Hozircha ma'lumot yo'q"
            description="Yangi xodim qo'shish uchun yuqoridagi tugmani bosing."
          />
        </div>
      </Card>
    </AdminLayout>
  );
};

export default StaffPage;
