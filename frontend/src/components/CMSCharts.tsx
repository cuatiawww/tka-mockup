'use client';

import React from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Title, Tooltip, Legend);

export interface SubtopicChartItem {
  label: string;
  subjectName: string;
  avgPct: number;
  count: number;
}

export function SubtopicMasteryBarChart({ items }: { items: SubtopicChartItem[] }) {
  if (items.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-xs text-[#64748B]">
        Belum ada data pengerjaan siswa untuk ditampilkan.
      </div>
    );
  }

  const data = {
    labels: items.map((i) =>
      i.label.length > 26 ? `${i.label.slice(0, 24)}…` : i.label
    ),
    datasets: [
      {
        label: 'Penguasaan (%)',
        data: items.map((i) => Math.max(2, i.avgPct)),
        backgroundColor: items.map((i) =>
          i.avgPct < 55 ? '#B91C1C' : i.avgPct < 75 ? '#D97706' : '#0F766E'
        ),
        borderRadius: 8,
        barThickness: 20,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const item = items[ctx.dataIndex];
            return ` ${item.avgPct}% (${item.count} jawaban • ${item.subjectName})`;
          },
        },
      },
    },
    scales: {
      x: {
        min: 0,
        max: 100,
        grid: { color: '#F1F5F9' },
        ticks: {
          color: '#64748B',
          font: { size: 11 },
          callback: (val) => `${val}%`,
        },
      },
      y: {
        grid: { display: false },
        ticks: { color: '#0F172A', font: { size: 11, weight: 'bold' } },
      },
    },
  };

  return (
    <div className="h-64 w-full">
      <Bar data={data} options={options} />
    </div>
  );
}

export function CognitiveBarChart({
  items,
}: {
  items: { label: string; accuracyPct: number; total: number }[];
}) {
  const hasData = items.some((i) => i.total > 0);
  if (!hasData) {
    return (
      <div className="h-60 flex items-center justify-center text-xs text-[#64748B]">
        Belum ada data akurasi kognitif siswa.
      </div>
    );
  }

  const data = {
    labels: items.map((i) => i.label),
    datasets: [
      {
        label: 'Akurasi (%)',
        data: items.map((i) => i.accuracyPct),
        backgroundColor: ['#1D4ED8', '#D97706', '#B91C1C'],
        borderRadius: 10,
        maxBarThickness: 54,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => {
            const item = items[ctx.dataIndex];
            return ` ${item.accuracyPct}% (${item.total} soal dijawab)`;
          },
        },
      },
    },
    scales: {
      y: {
        min: 0,
        max: 100,
        grid: { color: '#F1F5F9' },
        ticks: { color: '#64748B', font: { size: 11 }, callback: (v) => `${v}%` },
      },
      x: {
        grid: { display: false },
        ticks: { color: '#0F172A', font: { size: 11, weight: 'bold' } },
      },
    },
  };

  return (
    <div className="h-60 w-full">
      <Bar data={data} options={options} />
    </div>
  );
}

export function QuestionFormatDoughnutChart({
  pg,
  mcma,
  kategori,
}: {
  pg: number;
  mcma: number;
  kategori: number;
}) {
  const data = {
    labels: ['PG Tunggal', 'PGK Multi-Jawaban', 'PGK Benar/Salah'],
    datasets: [
      {
        data: [pg, mcma, kategori],
        backgroundColor: ['#1D4ED8', '#B91C1C', '#0F766E'],
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  const options: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '64%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
          padding: 14,
          color: '#334155',
          font: { size: 11, weight: 'bold' },
        },
      },
    },
  };

  return (
    <div className="h-60 w-full">
      <Doughnut data={data} options={options} />
    </div>
  );
}

export function RoleDistributionDoughnutChart({
  superAdmins,
  teachers,
  students,
}: {
  superAdmins: number;
  teachers: number;
  students: number;
}) {
  const data = {
    labels: ['Super Admin', 'Guru / Pengajar', 'Siswa'],
    datasets: [
      {
        data: [superAdmins, teachers, students],
        backgroundColor: ['#0F172A', '#B91C1C', '#D97706'],
        borderWidth: 2,
        borderColor: '#FFFFFF',
      },
    ],
  };

  const options: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '64%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
          padding: 14,
          color: '#334155',
          font: { size: 11, weight: 'bold' },
        },
      },
    },
  };

  return (
    <div className="h-60 w-full">
      <Doughnut data={data} options={options} />
    </div>
  );
}
