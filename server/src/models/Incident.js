import mongoose from 'mongoose';

export const INCIDENT_SEVERITIES = ['P1', 'P2', 'P3'];
export const INCIDENT_STATUSES = [
  'investigating',
  'identified',
  'monitoring',
  'resolved',
];

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
      minlength: [4, 'Incident title must be at least 4 characters'],
      maxlength: [140, 'Incident title cannot exceed 140 characters'],
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Target service is required'],
      index: true,
    },
    severity: {
      type: String,
      enum: INCIDENT_SEVERITIES,
      default: 'P2',
    },
    status: {
      type: String,
      enum: INCIDENT_STATUSES,
      default: 'investigating',
    },
    reportedBy: {
      type: String,
      required: [true, 'Reporter name is required'],
      trim: true,
      maxlength: [80, 'Reporter name cannot exceed 80 characters'],
    },
    rootCause: {
      type: String,
      trim: true,
      maxlength: [1000, 'Root cause cannot exceed 1000 characters'],
      default: '',
    },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Resolution notes cannot exceed 1000 characters'],
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

incidentSchema.index({ status: 1, severity: 1, createdAt: -1 });

export const Incident = mongoose.model('Incident', incidentSchema);
