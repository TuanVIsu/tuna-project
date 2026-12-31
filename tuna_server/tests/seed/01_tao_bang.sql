-- =====================================================================
-- TUNA - TẠO CẤU TRÚC CSDL (30 bảng, khóa ngoại, ràng buộc, chỉ mục)
-- Xuất từ CSDL kiểm thử đã đồng bộ với CSDL thật (04/12/2026).
-- Chạy trên một CSDL/Supabase project TRỐNG (chưa có các bảng này).
-- =====================================================================
BEGIN;
--
-- Name: academic_cohorts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.academic_cohorts (
    id integer NOT NULL,
    cohort_code character varying(20) NOT NULL,
    admission_year integer NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: academic_cohorts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.academic_cohorts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: academic_cohorts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.academic_cohorts_id_seq OWNED BY public.academic_cohorts.id;


--
-- Name: admin_audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_audit_logs (
    id integer NOT NULL,
    actor_id integer,
    actor_name character varying(100) NOT NULL,
    actor_role character varying(30) NOT NULL,
    action character varying(100) NOT NULL,
    target character varying(150),
    details text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: admin_audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admin_audit_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admin_audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admin_audit_logs_id_seq OWNED BY public.admin_audit_logs.id;


--
-- Name: admin_library_resources; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admin_library_resources (
    id integer NOT NULL,
    faculty_majors text[] NOT NULL,
    academic_year integer DEFAULT 1 NOT NULL,
    semester integer DEFAULT 1 NOT NULL,
    subject_name character varying(255) NOT NULL,
    is_reference boolean DEFAULT false,
    resource_type character varying(20) NOT NULL,
    title character varying(255) NOT NULL,
    file_type character varying(20),
    file_size character varying(50),
    download_url text DEFAULT '#'::text,
    embed_url text,
    duration character varying(20),
    author character varying(100) DEFAULT 'Ban Đào Tạo'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    sub_category character varying(50) DEFAULT 'lecture_slide'::character varying,
    is_published boolean DEFAULT true,
    view_count integer DEFAULT 0,
    download_count integer DEFAULT 0,
    curriculum_subject_code character varying(30),
    CONSTRAINT admin_library_resources_resource_type_check CHECK (((resource_type)::text = ANY (ARRAY[('doc'::character varying)::text, ('video'::character varying)::text])))
);


--
-- Name: admin_library_resources_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admin_library_resources_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admin_library_resources_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admin_library_resources_id_seq OWNED BY public.admin_library_resources.id;


--
-- Name: ai_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_tasks (
    id character varying(100) NOT NULL,
    user_id integer,
    feature_id character varying(50) NOT NULL,
    content_hash character varying(64),
    doc_name character varying(255),
    status character varying(20) NOT NULL,
    config jsonb,
    result_data jsonb,
    error_message text,
    is_saved boolean DEFAULT false,
    hidden_in_history boolean DEFAULT false,
    is_daily boolean DEFAULT false,
    daily_date date,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    source text DEFAULT 'Kiến thức chung AI'::text,
    CONSTRAINT ai_tasks_status_check CHECK (((status)::text = ANY (ARRAY[('loading'::character varying)::text, ('done'::character varying)::text, ('error'::character varying)::text])))
);


--
-- Name: ai_token_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ai_token_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    feature_type character varying(50) NOT NULL,
    prompt_tokens integer DEFAULT 0,
    completion_tokens integer DEFAULT 0,
    total_tokens integer DEFAULT 0,
    cost_usd numeric(10,6) DEFAULT 0.000000,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: ai_token_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ai_token_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ai_token_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ai_token_logs_id_seq OWNED BY public.ai_token_logs.id;


--
-- Name: chunk_texts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chunk_texts (
    chunk_hash character(64) NOT NULL,
    text text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: community_messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.community_messages (
    id integer NOT NULL,
    user_id integer NOT NULL,
    category character varying(50) DEFAULT 'all'::character varying,
    content text NOT NULL,
    image_url text,
    is_ai boolean DEFAULT false,
    reply_to jsonb,
    is_recalled boolean DEFAULT false,
    is_anonymous boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: community_messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.community_messages_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: community_messages_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.community_messages_id_seq OWNED BY public.community_messages.id;


--
-- Name: curriculum_plans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.curriculum_plans (
    id integer NOT NULL,
    major_code character varying(30) DEFAULT '7480104'::character varying NOT NULL,
    major_name character varying(150) DEFAULT 'Hệ Thống Thông Tin'::character varying NOT NULL,
    cohort character varying(20) DEFAULT 'K23'::character varying NOT NULL,
    class_name character varying(50),
    academic_year character varying(50) NOT NULL,
    semester_index integer NOT NULL,
    semester_name character varying(50) NOT NULL,
    subject_code character varying(30) NOT NULL,
    subject_name character varying(255) NOT NULL,
    credits_structure character varying(50),
    credits integer DEFAULT 3 NOT NULL,
    subject_type character varying(30) DEFAULT 'mandatory'::character varying NOT NULL,
    difficulty_base numeric(3,1) DEFAULT 1.0,
    prerequisite character varying(255),
    cumulative_credits integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT curriculum_plans_semester_index_check CHECK (((semester_index >= 1) AND (semester_index <= 15))),
    CONSTRAINT curriculum_plans_subject_type_check CHECK (((subject_type)::text = ANY (ARRAY[('mandatory'::character varying)::text, ('elective'::character varying)::text])))
);


--
-- Name: curriculum_plans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.curriculum_plans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: curriculum_plans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.curriculum_plans_id_seq OWNED BY public.curriculum_plans.id;


--
-- Name: doc_chunks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.doc_chunks (
    doc_key character varying(160) NOT NULL,
    "position" integer NOT NULL,
    chunk_hash character(64) NOT NULL,
    char_count integer DEFAULT 0 NOT NULL
);


--
-- Name: doc_index; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.doc_index (
    doc_key character varying(160) NOT NULL,
    owner_user_id integer,
    visibility character varying(10) DEFAULT 'private'::character varying NOT NULL,
    title character varying(255),
    subject character varying(150),
    doc_hash character(64) NOT NULL,
    chunk_count integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: exam_test_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exam_test_items (
    id integer NOT NULL,
    exam_id integer NOT NULL,
    question_id integer NOT NULL,
    order_index integer DEFAULT 1
);


--
-- Name: exam_test_items_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.exam_test_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: exam_test_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.exam_test_items_id_seq OWNED BY public.exam_test_items.id;


--
-- Name: exam_tests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exam_tests (
    id integer NOT NULL,
    title character varying(255) NOT NULL,
    subject_name character varying(150) NOT NULL,
    subject_code character varying(50),
    faculty_major character varying(100) DEFAULT 'Hệ Thống Thông Tin'::character varying,
    academic_year integer DEFAULT 1,
    semester integer DEFAULT 1,
    duration_minutes integer DEFAULT 45,
    pass_score integer DEFAULT 5,
    total_questions integer DEFAULT 0,
    is_published boolean DEFAULT true,
    exam_type character varying(30) DEFAULT 'multiple_choice'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: exam_tests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.exam_tests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: exam_tests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.exam_tests_id_seq OWNED BY public.exam_tests.id;


--
-- Name: faculty_majors; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faculty_majors (
    id integer NOT NULL,
    major_code character varying(20) NOT NULL,
    major_name character varying(150) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    total_years numeric(3,1) DEFAULT 4,
    semesters_per_year integer DEFAULT 3,
    total_credits_required integer DEFAULT 130,
    is_active boolean DEFAULT true,
    applied_cohort character varying(255) DEFAULT 'ALL'::character varying
);


--
-- Name: faculty_majors_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.faculty_majors_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: faculty_majors_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.faculty_majors_id_seq OWNED BY public.faculty_majors.id;


--
-- Name: learning_timelines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.learning_timelines (
    id integer NOT NULL,
    user_id integer NOT NULL,
    subject character varying(150) NOT NULL,
    goal_level character varying(50) NOT NULL,
    timeline_date date NOT NULL,
    time_slot character varying(50) NOT NULL,
    task_type character varying(50) NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    duration_minutes integer DEFAULT 15,
    is_completed boolean DEFAULT false,
    action_target character varying(50) DEFAULT 'tasks'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: learning_timelines_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.learning_timelines_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: learning_timelines_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.learning_timelines_id_seq OWNED BY public.learning_timelines.id;


--
-- Name: questions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.questions (
    id integer NOT NULL,
    subject character varying(150) NOT NULL,
    subject_code character varying(50),
    difficulty character varying(50) DEFAULT 'Căn bản'::character varying,
    question text NOT NULL,
    options jsonb NOT NULL,
    answer character varying(10) NOT NULL,
    explain text,
    flashcard_data jsonb,
    is_verified boolean DEFAULT false,
    usage_count integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    chunk_hash character(64),
    kind character varying(16) DEFAULT 'quiz'::character varying NOT NULL,
    prompt_version integer DEFAULT 1 NOT NULL,
    status character varying(16) DEFAULT 'active'::character varying NOT NULL,
    visibility character varying(10) DEFAULT 'public'::character varying NOT NULL,
    origin character varying(16) DEFAULT 'legacy'::character varying NOT NULL,
    report_count integer DEFAULT 0 NOT NULL
);


--
-- Name: questions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.questions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: questions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.questions_id_seq OWNED BY public.questions.id;


--
-- Name: quiz_answer_attempts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.quiz_answer_attempts (
    id integer NOT NULL,
    user_id integer NOT NULL,
    question_id integer,
    subject character varying(150) NOT NULL,
    is_correct boolean NOT NULL,
    selected_answer character varying(10),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: quiz_answer_attempts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.quiz_answer_attempts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: quiz_answer_attempts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.quiz_answer_attempts_id_seq OWNED BY public.quiz_answer_attempts.id;


--
-- Name: schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schedules (
    id integer NOT NULL,
    schedule_scope character varying(20) DEFAULT 'academic'::character varying NOT NULL,
    user_id integer,
    student_code character varying(30),
    faculty_major character varying(100),
    class_name character varying(50),
    cohort character varying(20),
    title character varying(255) NOT NULL,
    subject_code character varying(30),
    curriculum_plan_id integer,
    credits integer DEFAULT 3,
    teacher_name character varying(100),
    room character varying(100),
    schedule_type character varying(30) DEFAULT 'study'::character varying,
    day_of_week integer,
    specific_date date,
    start_period integer,
    end_period integer,
    time_slot character varying(50),
    note text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT schedules_day_of_week_check CHECK (((day_of_week >= 2) AND (day_of_week <= 8))),
    CONSTRAINT schedules_schedule_scope_check CHECK (((schedule_scope)::text = ANY (ARRAY[('academic'::character varying)::text, ('personal'::character varying)::text]))),
    CONSTRAINT schedules_schedule_type_check CHECK (((schedule_type)::text = ANY (ARRAY[('study'::character varying)::text, ('exam'::character varying)::text, ('practice'::character varying)::text, ('custom'::character varying)::text])))
);


--
-- Name: schedules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.schedules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: schedules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.schedules_id_seq OWNED BY public.schedules.id;


--
-- Name: streak_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.streak_logs (
    id integer NOT NULL,
    user_id integer NOT NULL,
    activity_date date NOT NULL,
    xp_earned integer DEFAULT 20,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: streak_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.streak_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: streak_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.streak_logs_id_seq OWNED BY public.streak_logs.id;


--
-- Name: student_course_grades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.student_course_grades (
    id integer NOT NULL,
    user_id integer NOT NULL,
    subject_code character varying(30) NOT NULL,
    subject_name character varying(255) NOT NULL,
    credits integer DEFAULT 3 NOT NULL,
    grade_letter character varying(10) DEFAULT 'B'::character varying,
    grade_number numeric(3,2) DEFAULT 3.0,
    is_passed boolean DEFAULT true,
    semester_learned integer DEFAULT 1,
    academic_year character varying(50) DEFAULT '2025-2026'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: student_course_grades_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.student_course_grades_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_course_grades_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.student_course_grades_id_seq OWNED BY public.student_course_grades.id;


--
-- Name: system_ai_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.system_ai_settings (
    id integer NOT NULL,
    daily_token_limit_per_user integer DEFAULT 15000,
    max_questions_per_gen integer DEFAULT 5,
    enable_ai_global boolean DEFAULT true,
    cache_ttl_hours integer DEFAULT 24,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: system_ai_settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.system_ai_settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: system_ai_settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.system_ai_settings_id_seq OWNED BY public.system_ai_settings.id;


--
-- Name: user_avatars; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_avatars (
    user_id integer NOT NULL,
    mime character varying(20) NOT NULL,
    data bytea NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: user_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_documents (
    id character varying(100) NOT NULL,
    user_id integer NOT NULL,
    name character varying(255) NOT NULL,
    size character varying(50),
    content text NOT NULL,
    download_url text DEFAULT ''::text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    subject character varying(150),
    type character varying(50) DEFAULT 'DOCUMENT'::character varying
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    auth_user_id uuid,
    zalo_id character varying(100),
    google_id character varying(100),
    email character varying(255),
    password_hash character varying(255),
    name character varying(255) NOT NULL,
    avatar text,
    role character varying(50) DEFAULT 'student'::character varying NOT NULL,
    custom_permissions text[] DEFAULT ARRAY[]::text[],
    student_code character varying(30),
    class_name character varying(50),
    faculty character varying(100),
    total_credits integer DEFAULT 0,
    assigned_subject character varying(150),
    is_active boolean DEFAULT true,
    is_verified boolean DEFAULT false,
    verification_status character varying(20) DEFAULT 'pending'::character varying,
    is_locked boolean DEFAULT false,
    lock_until timestamp with time zone,
    lock_reason text,
    warning_count integer DEFAULT 0,
    warning_reason text,
    xp_points integer DEFAULT 0,
    current_streak integer DEFAULT 0,
    longest_streak integer DEFAULT 0,
    streak_freeze_count integer DEFAULT 1,
    last_active_date date DEFAULT CURRENT_DATE,
    otp_code character varying(20),
    otp_expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    last_warning_reason text,
    avatar_version bigint,
    cohort character varying(20),
    profile_request jsonb,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY (ARRAY[('student'::character varying)::text, ('teacher'::character varying)::text, ('super_admin'::character varying)::text])))
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: academic_cohorts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_cohorts ALTER COLUMN id SET DEFAULT nextval('public.academic_cohorts_id_seq'::regclass);


--
-- Name: admin_audit_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_logs ALTER COLUMN id SET DEFAULT nextval('public.admin_audit_logs_id_seq'::regclass);


--
-- Name: admin_library_resources id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_library_resources ALTER COLUMN id SET DEFAULT nextval('public.admin_library_resources_id_seq'::regclass);


--
-- Name: ai_token_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_token_logs ALTER COLUMN id SET DEFAULT nextval('public.ai_token_logs_id_seq'::regclass);


--
-- Name: community_messages id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_messages ALTER COLUMN id SET DEFAULT nextval('public.community_messages_id_seq'::regclass);


--
-- Name: curriculum_plans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.curriculum_plans ALTER COLUMN id SET DEFAULT nextval('public.curriculum_plans_id_seq'::regclass);


--
-- Name: exam_test_items id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_test_items ALTER COLUMN id SET DEFAULT nextval('public.exam_test_items_id_seq'::regclass);


--
-- Name: exam_tests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_tests ALTER COLUMN id SET DEFAULT nextval('public.exam_tests_id_seq'::regclass);


--
-- Name: faculty_majors id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_majors ALTER COLUMN id SET DEFAULT nextval('public.faculty_majors_id_seq'::regclass);


--
-- Name: learning_timelines id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.learning_timelines ALTER COLUMN id SET DEFAULT nextval('public.learning_timelines_id_seq'::regclass);


--
-- Name: questions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions ALTER COLUMN id SET DEFAULT nextval('public.questions_id_seq'::regclass);


--
-- Name: quiz_answer_attempts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quiz_answer_attempts ALTER COLUMN id SET DEFAULT nextval('public.quiz_answer_attempts_id_seq'::regclass);


--
-- Name: schedules id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules ALTER COLUMN id SET DEFAULT nextval('public.schedules_id_seq'::regclass);


--
-- Name: streak_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.streak_logs ALTER COLUMN id SET DEFAULT nextval('public.streak_logs_id_seq'::regclass);


--
-- Name: student_course_grades id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_course_grades ALTER COLUMN id SET DEFAULT nextval('public.student_course_grades_id_seq'::regclass);


--
-- Name: system_ai_settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_ai_settings ALTER COLUMN id SET DEFAULT nextval('public.system_ai_settings_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: academic_cohorts academic_cohorts_cohort_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_cohorts
    ADD CONSTRAINT academic_cohorts_cohort_code_key UNIQUE (cohort_code);


--
-- Name: academic_cohorts academic_cohorts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_cohorts
    ADD CONSTRAINT academic_cohorts_pkey PRIMARY KEY (id);


--
-- Name: admin_audit_logs admin_audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_pkey PRIMARY KEY (id);


--
-- Name: admin_library_resources admin_library_resources_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_library_resources
    ADD CONSTRAINT admin_library_resources_pkey PRIMARY KEY (id);


--
-- Name: ai_tasks ai_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_tasks
    ADD CONSTRAINT ai_tasks_pkey PRIMARY KEY (id);


--
-- Name: ai_token_logs ai_token_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_token_logs
    ADD CONSTRAINT ai_token_logs_pkey PRIMARY KEY (id);


--
-- Name: chunk_texts chunk_texts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chunk_texts
    ADD CONSTRAINT chunk_texts_pkey PRIMARY KEY (chunk_hash);


--
-- Name: community_messages community_messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_messages
    ADD CONSTRAINT community_messages_pkey PRIMARY KEY (id);


--
-- Name: curriculum_plans curriculum_plans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.curriculum_plans
    ADD CONSTRAINT curriculum_plans_pkey PRIMARY KEY (id);


--
-- Name: doc_chunks doc_chunks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doc_chunks
    ADD CONSTRAINT doc_chunks_pkey PRIMARY KEY (doc_key, "position");


--
-- Name: doc_index doc_index_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doc_index
    ADD CONSTRAINT doc_index_pkey PRIMARY KEY (doc_key);


--
-- Name: exam_test_items exam_test_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_test_items
    ADD CONSTRAINT exam_test_items_pkey PRIMARY KEY (id);


--
-- Name: exam_tests exam_tests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_tests
    ADD CONSTRAINT exam_tests_pkey PRIMARY KEY (id);


--
-- Name: faculty_majors faculty_majors_major_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_majors
    ADD CONSTRAINT faculty_majors_major_code_key UNIQUE (major_code);


--
-- Name: faculty_majors faculty_majors_major_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_majors
    ADD CONSTRAINT faculty_majors_major_name_key UNIQUE (major_name);


--
-- Name: faculty_majors faculty_majors_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_majors
    ADD CONSTRAINT faculty_majors_pkey PRIMARY KEY (id);


--
-- Name: learning_timelines learning_timelines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.learning_timelines
    ADD CONSTRAINT learning_timelines_pkey PRIMARY KEY (id);


--
-- Name: questions questions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions
    ADD CONSTRAINT questions_pkey PRIMARY KEY (id);


--
-- Name: quiz_answer_attempts quiz_answer_attempts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quiz_answer_attempts
    ADD CONSTRAINT quiz_answer_attempts_pkey PRIMARY KEY (id);


--
-- Name: schedules schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_pkey PRIMARY KEY (id);


--
-- Name: streak_logs streak_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.streak_logs
    ADD CONSTRAINT streak_logs_pkey PRIMARY KEY (id);


--
-- Name: student_course_grades student_course_grades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_course_grades
    ADD CONSTRAINT student_course_grades_pkey PRIMARY KEY (id);


--
-- Name: system_ai_settings system_ai_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.system_ai_settings
    ADD CONSTRAINT system_ai_settings_pkey PRIMARY KEY (id);


--
-- Name: curriculum_plans unique_curriculum_record; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.curriculum_plans
    ADD CONSTRAINT unique_curriculum_record UNIQUE (class_name, cohort, semester_index, subject_code);


--
-- Name: exam_test_items unique_exam_question; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_test_items
    ADD CONSTRAINT unique_exam_question UNIQUE (exam_id, question_id);


--
-- Name: questions unique_subject_question_content; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.questions
    ADD CONSTRAINT unique_subject_question_content UNIQUE (subject, question);


--
-- Name: streak_logs unique_user_daily_activity; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.streak_logs
    ADD CONSTRAINT unique_user_daily_activity UNIQUE (user_id, activity_date);


--
-- Name: student_course_grades unique_user_subject_grade; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_course_grades
    ADD CONSTRAINT unique_user_subject_grade UNIQUE (user_id, subject_code);


--
-- Name: user_avatars user_avatars_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_avatars
    ADD CONSTRAINT user_avatars_pkey PRIMARY KEY (user_id);


--
-- Name: user_documents user_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_documents
    ADD CONSTRAINT user_documents_pkey PRIMARY KEY (id);


--
-- Name: users users_auth_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_auth_user_id_key UNIQUE (auth_user_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_google_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_google_id_key UNIQUE (google_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_student_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_student_code_key UNIQUE (student_code);


--
-- Name: users users_zalo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_zalo_id_key UNIQUE (zalo_id);


--
-- Name: idx_attempts_user_question; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attempts_user_question ON public.quiz_answer_attempts USING btree (user_id, question_id);


--
-- Name: idx_doc_chunks_hash; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_doc_chunks_hash ON public.doc_chunks USING btree (chunk_hash);


--
-- Name: idx_questions_chunk; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_questions_chunk ON public.questions USING btree (chunk_hash, kind, difficulty) WHERE (chunk_hash IS NOT NULL);


--
-- Name: idx_token_logs_user_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_token_logs_user_time ON public.ai_token_logs USING btree (user_id, created_at);


--
-- Name: admin_audit_logs admin_audit_logs_actor_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admin_audit_logs
    ADD CONSTRAINT admin_audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: ai_tasks ai_tasks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_tasks
    ADD CONSTRAINT ai_tasks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: ai_token_logs ai_token_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ai_token_logs
    ADD CONSTRAINT ai_token_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: community_messages community_messages_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_messages
    ADD CONSTRAINT community_messages_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: doc_chunks doc_chunks_doc_key_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doc_chunks
    ADD CONSTRAINT doc_chunks_doc_key_fkey FOREIGN KEY (doc_key) REFERENCES public.doc_index(doc_key) ON DELETE CASCADE;


--
-- Name: doc_index doc_index_owner_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.doc_index
    ADD CONSTRAINT doc_index_owner_user_id_fkey FOREIGN KEY (owner_user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: exam_test_items exam_test_items_exam_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_test_items
    ADD CONSTRAINT exam_test_items_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES public.exam_tests(id) ON DELETE CASCADE;


--
-- Name: exam_test_items exam_test_items_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_test_items
    ADD CONSTRAINT exam_test_items_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;


--
-- Name: learning_timelines learning_timelines_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.learning_timelines
    ADD CONSTRAINT learning_timelines_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: quiz_answer_attempts quiz_answer_attempts_question_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quiz_answer_attempts
    ADD CONSTRAINT quiz_answer_attempts_question_id_fkey FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE SET NULL;


--
-- Name: quiz_answer_attempts quiz_answer_attempts_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.quiz_answer_attempts
    ADD CONSTRAINT quiz_answer_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: schedules schedules_curriculum_plan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_curriculum_plan_id_fkey FOREIGN KEY (curriculum_plan_id) REFERENCES public.curriculum_plans(id) ON DELETE SET NULL;


--
-- Name: schedules schedules_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: streak_logs streak_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.streak_logs
    ADD CONSTRAINT streak_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: student_course_grades student_course_grades_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_course_grades
    ADD CONSTRAINT student_course_grades_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_avatars user_avatars_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_avatars
    ADD CONSTRAINT user_avatars_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: user_documents user_documents_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_documents
    ADD CONSTRAINT user_documents_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

-- =====================================================================
-- [MT-A1] Nhiều trường: giống scripts/a1_nhieu_truong.sql
-- =====================================================================
-- 1. Bảng mới
CREATE TABLE IF NOT EXISTS public.schools (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  short_name VARCHAR(50),
  logo_url TEXT,
  primary_color VARCHAR(20),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS public.campuses (
  id SERIAL PRIMARY KEY,
  school_id INTEGER NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(255) NOT NULL,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT campuses_school_code_key UNIQUE (school_id, code),
  CONSTRAINT campuses_id_school_key UNIQUE (id, school_id)
);
CREATE TABLE IF NOT EXISTS public.school_email_domains (
  id SERIAL PRIMARY KEY,
  school_id INTEGER NOT NULL REFERENCES public.schools(id) ON DELETE RESTRICT,
  domain VARCHAR(255) NOT NULL UNIQUE CHECK (domain = LOWER(domain)),
  include_subdomains BOOLEAN NOT NULL DEFAULT FALSE
);

-- 2. Trường số 1
INSERT INTO public.schools (id, code, name, short_name)
VALUES (1, 'CTUT', 'Trường Đại học Kỹ thuật - Công nghệ Cần Thơ', 'CTUT') ON CONFLICT (id) DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id = 1 AND code = 'CTUT') THEN
    RAISE EXCEPTION 'Trường số 1 không phải CTUT, dừng để không gán nhầm dữ liệu';
  END IF;
END $$;
SELECT setval(pg_get_serial_sequence('public.schools', 'id'), (SELECT MAX(id) FROM public.schools));
INSERT INTO public.school_email_domains (school_id, domain, include_subdomains)
VALUES (1, 'ctuet.edu.vn', TRUE) ON CONFLICT (domain) DO NOTHING;

-- 3. Mã trường cho 14 bảng
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT users_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.faculty_majors ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT faculty_majors_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.academic_cohorts ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT academic_cohorts_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.curriculum_plans ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT curriculum_plans_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT schedules_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.admin_library_resources ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT admin_library_resources_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT questions_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.exam_tests ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT exam_tests_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.doc_index ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT doc_index_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.chunk_texts ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT chunk_texts_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.community_messages ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT community_messages_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT admin_audit_logs_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.system_ai_settings ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT system_ai_settings_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;
ALTER TABLE public.ai_tasks ADD COLUMN IF NOT EXISTS school_id INTEGER NOT NULL DEFAULT 1
  CONSTRAINT ai_tasks_school_id_fkey REFERENCES public.schools(id) ON DELETE RESTRICT;

-- 4. Cơ sở (để trống được; phải thuộc đúng trường)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS campus_id INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_campus_school_fkey' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_campus_school_fkey
      FOREIGN KEY (campus_id, school_id) REFERENCES public.campuses (id, school_id) ON DELETE RESTRICT;
  END IF;
END $$;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS campus_id INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_campus_school_fkey' AND conrelid = 'public.schedules'::regclass) THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_campus_school_fkey
      FOREIGN KEY (campus_id, school_id) REFERENCES public.campuses (id, school_id) ON DELETE RESTRICT;
  END IF;
END $$;

-- 5. Không trùng trong cùng một trường
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_school_student_code_key' AND conrelid = 'public.users'::regclass) THEN
    ALTER TABLE public.users ADD CONSTRAINT users_school_student_code_key
      UNIQUE (school_id, student_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'faculty_majors_school_code_key' AND conrelid = 'public.faculty_majors'::regclass) THEN
    ALTER TABLE public.faculty_majors ADD CONSTRAINT faculty_majors_school_code_key
      UNIQUE (school_id, major_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'faculty_majors_school_name_key' AND conrelid = 'public.faculty_majors'::regclass) THEN
    ALTER TABLE public.faculty_majors ADD CONSTRAINT faculty_majors_school_name_key
      UNIQUE (school_id, major_name);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'academic_cohorts_school_code_key' AND conrelid = 'public.academic_cohorts'::regclass) THEN
    ALTER TABLE public.academic_cohorts ADD CONSTRAINT academic_cohorts_school_code_key
      UNIQUE (school_id, cohort_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'curriculum_plans_school_record_key' AND conrelid = 'public.curriculum_plans'::regclass) THEN
    ALTER TABLE public.curriculum_plans ADD CONSTRAINT curriculum_plans_school_record_key
      UNIQUE (school_id, class_name, cohort, semester_index, subject_code);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'questions_school_content_key' AND conrelid = 'public.questions'::regclass) THEN
    ALTER TABLE public.questions ADD CONSTRAINT questions_school_content_key
      UNIQUE (school_id, subject, question);
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chunk_texts_school_hash_key' AND conrelid = 'public.chunk_texts'::regclass) THEN
    ALTER TABLE public.chunk_texts ADD CONSTRAINT chunk_texts_school_hash_key
      UNIQUE (school_id, chunk_hash);
  END IF;
END $$;

-- =====================================================================
-- [MT-A2] Chặn theo trường: giống scripts/a2_tach_du_lieu.sql + a2_truoc_khi_them_truong.sql
-- =====================================================================
-- 1. Vai trò quyền thấp cho server
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tuna_app') THEN
    CREATE ROLE tuna_app NOLOGIN;
  END IF;
END $$;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tuna_app' AND (rolsuper OR rolbypassrls OR rolcanlogin)) THEN
    RAISE EXCEPTION 'Vai trò tuna_app đang có quyền quá cao, dừng lại';
  END IF;
  EXECUTE format('GRANT tuna_app TO %I', current_user);
END $$;
GRANT USAGE ON SCHEMA public TO tuna_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.faculty_majors, public.academic_cohorts, public.curriculum_plans, public.admin_library_resources, public.questions, public.exam_tests, public.chunk_texts, public.system_ai_settings, public.users, public.admin_audit_logs, public.schedules, public.doc_index, public.community_messages, public.ai_tasks, public.student_course_grades, public.learning_timelines, public.streak_logs, public.ai_token_logs, public.user_documents, public.user_avatars, public.quiz_answer_attempts, public.exam_test_items, public.doc_chunks
  TO tuna_app;
GRANT SELECT ON public.schools, public.campuses TO tuna_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tuna_app;

-- 2. Trường của truy vấn đang chạy
CREATE OR REPLACE FUNCTION public.app_school_id() RETURNS INTEGER
  LANGUAGE sql STABLE SET search_path = ''
  AS $$ SELECT NULLIF(current_setting('app.school_id', true), '')::integer $$;

-- Mã trường mặc định khi thêm dòng: trường của truy vấn; chạy tay trong SQL Editor thì lấy trường duy nhất.
-- Có từ 2 trường trở lên mà không nói rõ trường nào -> NULL -> bị từ chối, không âm thầm ghi vào CTUT.
CREATE OR REPLACE FUNCTION public.app_default_school() RETURNS INTEGER
  LANGUAGE sql STABLE SET search_path = ''
  AS $$ SELECT COALESCE(public.app_school_id(),
    (SELECT MIN(id) FROM public.schools HAVING COUNT(*) = 1)) $$;

ALTER TABLE public.users ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.faculty_majors ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.academic_cohorts ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.curriculum_plans ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.schedules ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.admin_library_resources ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.questions ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.exam_tests ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.doc_index ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.chunk_texts ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.community_messages ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.admin_audit_logs ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.system_ai_settings ALTER COLUMN school_id SET DEFAULT public.app_default_school();
ALTER TABLE public.ai_tasks ALTER COLUMN school_id SET DEFAULT public.app_default_school();

-- 3. Quy tắc chặn
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_email_domains ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schools;
CREATE POLICY tuna_school ON public.schools FOR SELECT TO tuna_app USING (id = (SELECT public.app_school_id()));
DROP POLICY IF EXISTS tuna_school ON public.campuses;
CREATE POLICY tuna_school ON public.campuses FOR SELECT TO tuna_app USING (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.faculty_majors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.faculty_majors;
CREATE POLICY tuna_school ON public.faculty_majors FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.academic_cohorts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.academic_cohorts;
CREATE POLICY tuna_school ON public.academic_cohorts FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.curriculum_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.curriculum_plans;
CREATE POLICY tuna_school ON public.curriculum_plans FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.admin_library_resources ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.admin_library_resources;
CREATE POLICY tuna_school ON public.admin_library_resources FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.questions;
CREATE POLICY tuna_school ON public.questions FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.exam_tests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.exam_tests;
CREATE POLICY tuna_school ON public.exam_tests FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.chunk_texts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.chunk_texts;
CREATE POLICY tuna_school ON public.chunk_texts FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.system_ai_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.system_ai_settings;
CREATE POLICY tuna_school ON public.system_ai_settings FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.users;
CREATE POLICY tuna_school ON public.users FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.admin_audit_logs;
CREATE POLICY tuna_school ON public.admin_audit_logs FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id()));

ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schedules;
CREATE POLICY tuna_school ON public.schedules FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND (schedules.user_id IS NULL OR EXISTS (SELECT 1 FROM public.users p WHERE p.id = schedules.user_id))
    AND (schedules.curriculum_plan_id IS NULL OR EXISTS (SELECT 1 FROM public.curriculum_plans p WHERE p.id = schedules.curriculum_plan_id)));

ALTER TABLE public.doc_index ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.doc_index;
CREATE POLICY tuna_school ON public.doc_index FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND (doc_index.owner_user_id IS NULL OR EXISTS (SELECT 1 FROM public.users p WHERE p.id = doc_index.owner_user_id)));

ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.community_messages;
CREATE POLICY tuna_school ON public.community_messages FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND EXISTS (SELECT 1 FROM public.users p WHERE p.id = community_messages.user_id));

ALTER TABLE public.ai_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.ai_tasks;
CREATE POLICY tuna_school ON public.ai_tasks FOR ALL TO tuna_app
  USING (school_id = (SELECT public.app_school_id()))
  WITH CHECK (school_id = (SELECT public.app_school_id())
    AND (ai_tasks.user_id IS NULL OR EXISTS (SELECT 1 FROM public.users p WHERE p.id = ai_tasks.user_id)));

ALTER TABLE public.student_course_grades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.student_course_grades;
CREATE POLICY tuna_school ON public.student_course_grades FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_course_grades.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_course_grades.user_id));

ALTER TABLE public.learning_timelines ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.learning_timelines;
CREATE POLICY tuna_school ON public.learning_timelines FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = learning_timelines.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = learning_timelines.user_id));

ALTER TABLE public.streak_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.streak_logs;
CREATE POLICY tuna_school ON public.streak_logs FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = streak_logs.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = streak_logs.user_id));

ALTER TABLE public.ai_token_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.ai_token_logs;
CREATE POLICY tuna_school ON public.ai_token_logs FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = ai_token_logs.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = ai_token_logs.user_id));

ALTER TABLE public.user_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.user_documents;
CREATE POLICY tuna_school ON public.user_documents FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_documents.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_documents.user_id));

ALTER TABLE public.user_avatars ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.user_avatars;
CREATE POLICY tuna_school ON public.user_avatars FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_avatars.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = user_avatars.user_id));

ALTER TABLE public.quiz_answer_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.quiz_answer_attempts;
CREATE POLICY tuna_school ON public.quiz_answer_attempts FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = quiz_answer_attempts.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = quiz_answer_attempts.user_id)
    AND (quiz_answer_attempts.question_id IS NULL OR EXISTS (SELECT 1 FROM public.questions p WHERE p.id = quiz_answer_attempts.question_id)));

ALTER TABLE public.exam_test_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.exam_test_items;
CREATE POLICY tuna_school ON public.exam_test_items FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.exam_tests p WHERE p.id = exam_test_items.exam_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.exam_tests p WHERE p.id = exam_test_items.exam_id)
    AND EXISTS (SELECT 1 FROM public.questions p WHERE p.id = exam_test_items.question_id));

ALTER TABLE public.doc_chunks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.doc_chunks;
CREATE POLICY tuna_school ON public.doc_chunks FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.doc_index p WHERE p.doc_key = doc_chunks.doc_key))
  WITH CHECK (EXISTS (SELECT 1 FROM public.doc_index p WHERE p.doc_key = doc_chunks.doc_key));

ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_student_code_key;
ALTER TABLE public.faculty_majors DROP CONSTRAINT IF EXISTS faculty_majors_major_code_key;
ALTER TABLE public.faculty_majors DROP CONSTRAINT IF EXISTS faculty_majors_major_name_key;
ALTER TABLE public.academic_cohorts DROP CONSTRAINT IF EXISTS academic_cohorts_cohort_code_key;
ALTER TABLE public.curriculum_plans DROP CONSTRAINT IF EXISTS unique_curriculum_record;
ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS unique_subject_question_content;
DO $$ BEGIN
  IF (SELECT array_length(conkey, 1) FROM pg_constraint WHERE conrelid = 'public.chunk_texts'::regclass AND contype = 'p') = 1 THEN
    ALTER TABLE public.chunk_texts DROP CONSTRAINT chunk_texts_pkey;
    ALTER TABLE public.chunk_texts ADD CONSTRAINT chunk_texts_pkey PRIMARY KEY (school_id, chunk_hash);
  END IF;
END $$;

-- =====================================================================
-- [B1] Buổi học nhiều lớp, môn học ghép: giống scripts/b1_lop_ghep_mon_hoc.sql
-- =====================================================================
-- 1. Các lớp học CÙNG một buổi với lớp chính (schedules.class_name). Mỗi lớp giữ môn theo khung CTĐT của mình.
CREATE TABLE IF NOT EXISTS public.schedule_classes (
  id SERIAL PRIMARY KEY,
  schedule_id INTEGER NOT NULL REFERENCES public.schedules(id) ON DELETE CASCADE,
  class_name VARCHAR(50) NOT NULL,
  faculty_major VARCHAR(100),
  cohort VARCHAR(20),
  curriculum_plan_id INTEGER REFERENCES public.curriculum_plans(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT schedule_classes_once UNIQUE (schedule_id, class_name)
);
CREATE INDEX IF NOT EXISTS idx_schedule_classes_class ON public.schedule_classes (UPPER(TRIM(class_name)));
CREATE INDEX IF NOT EXISTS idx_schedule_classes_plan ON public.schedule_classes (curriculum_plan_id);

-- 2. Môn học ghép của từng sinh viên (học vượt, học lại, cải thiện).
--    class_name = lớp học cùng; để trống = môn đã học/được miễn, chỉ ẩn khỏi lịch lớp gốc.
CREATE TABLE IF NOT EXISTS public.student_courses (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subject_code VARCHAR(30),
  subject_name VARCHAR(255) NOT NULL,
  class_name VARCHAR(50),
  reason VARCHAR(20) NOT NULL DEFAULT 'hoc_vuot',
  status VARCHAR(10) NOT NULL DEFAULT 'pending',
  note VARCHAR(300),
  decided_by INTEGER REFERENCES public.users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT student_courses_once UNIQUE (user_id, subject_name),
  CONSTRAINT student_courses_reason_check CHECK (reason IN ('hoc_vuot', 'hoc_lai', 'cai_thien', 'da_hoc')),
  CONSTRAINT student_courses_status_check CHECK (status IN ('pending', 'approved', 'rejected')),
  CONSTRAINT student_courses_class_check CHECK ((reason = 'da_hoc') = (class_name IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_student_courses_status ON public.student_courses (status);

-- 3. Học liệu / đề thi dùng cho nhiều ngành: mã môn tương ứng ở các ngành khác
ALTER TABLE public.admin_library_resources ADD COLUMN IF NOT EXISTS related_codes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.exam_tests ADD COLUMN IF NOT EXISTS related_codes TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.exam_tests ADD COLUMN IF NOT EXISTS faculty_majors TEXT[] NOT NULL DEFAULT '{}'; -- trống = chỉ ngành ở cột faculty_major

-- 4. Chặn theo trường + cấp quyền cho server
ALTER TABLE public.schedule_classes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.schedule_classes;
CREATE POLICY tuna_school ON public.schedule_classes FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.schedules p WHERE p.id = schedule_classes.schedule_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.schedules p WHERE p.id = schedule_classes.schedule_id)
    AND (schedule_classes.curriculum_plan_id IS NULL OR EXISTS (SELECT 1 FROM public.curriculum_plans p WHERE p.id = schedule_classes.curriculum_plan_id)));

ALTER TABLE public.student_courses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.student_courses;
CREATE POLICY tuna_school ON public.student_courses FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_courses.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_courses.user_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule_classes, public.student_courses TO tuna_app;
GRANT USAGE, SELECT ON SEQUENCE public.schedule_classes_id_seq, public.student_courses_id_seq TO tuna_app;

-- =====================================================================
-- [B4] Báo nghỉ, học bù, thông báo: giống scripts/b4_bao_nghi_thong_bao.sql
-- =====================================================================
-- 1. Buổi học được báo nghỉ (cancelled_at có giá trị = nghỉ) và buổi học bù (makeup_of trỏ về buổi đã nghỉ)
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(300);
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS cancelled_by INTEGER;
ALTER TABLE public.schedules ADD COLUMN IF NOT EXISTS makeup_of INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_cancelled_by_fkey' AND conrelid = 'public.schedules'::regclass) THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES public.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schedules_makeup_of_fkey' AND conrelid = 'public.schedules'::regclass) THEN
    ALTER TABLE public.schedules ADD CONSTRAINT schedules_makeup_of_fkey FOREIGN KEY (makeup_of) REFERENCES public.schedules(id) ON DELETE SET NULL;
  END IF;
END $$;
-- Mỗi buổi nghỉ chỉ có một buổi bù
CREATE UNIQUE INDEX IF NOT EXISTS schedules_makeup_once ON public.schedules (makeup_of) WHERE makeup_of IS NOT NULL;

-- 2. Tin gửi cho từng sinh viên (hiện ở chuông thông báo)
CREATE TABLE IF NOT EXISTS public.student_notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  schedule_id INTEGER REFERENCES public.schedules(id) ON DELETE SET NULL,
  type VARCHAR(20) NOT NULL,
  title VARCHAR(200) NOT NULL,
  body VARCHAR(600) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT student_notifications_type_check CHECK (type IN ('cancelled', 'restored', 'makeup', 'moved', 'exam'))
);
CREATE INDEX IF NOT EXISTS idx_student_notifications_user ON public.student_notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_student_notifications_schedule ON public.student_notifications (schedule_id);
CREATE UNIQUE INDEX IF NOT EXISTS student_notifications_exam_once ON public.student_notifications (user_id, schedule_id) WHERE type = 'exam'; -- b5

-- 3. Thiết bị (trình duyệt) mà sinh viên cho phép nhận thông báo đẩy
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh VARCHAR(200) NOT NULL,
  auth VARCHAR(100) NOT NULL,
  streak_reminded_on DATE, -- b5
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint)
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON public.push_subscriptions (user_id);

-- 4. Chặn theo trường + cấp quyền cho server
ALTER TABLE public.student_notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.student_notifications;
CREATE POLICY tuna_school ON public.student_notifications FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_notifications.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = student_notifications.user_id));

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tuna_school ON public.push_subscriptions;
CREATE POLICY tuna_school ON public.push_subscriptions FOR ALL TO tuna_app
  USING (EXISTS (SELECT 1 FROM public.users p WHERE p.id = push_subscriptions.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM public.users p WHERE p.id = push_subscriptions.user_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_notifications, public.push_subscriptions TO tuna_app;
GRANT USAGE, SELECT ON SEQUENCE public.student_notifications_id_seq, public.push_subscriptions_id_seq TO tuna_app;


COMMIT;
