-- tests/schema.sql: cấu trúc bảng (KHÔNG có dữ liệu) dùng để dựng CSDL kiểm thử riêng cho tests/qa.test.js
-- Table: public.academic_cohorts

CREATE TABLE public.academic_cohorts (

	id SERIAL NOT NULL, 

	cohort_code VARCHAR(20) NOT NULL, 

	admission_year INTEGER NOT NULL, 

	is_active BOOLEAN DEFAULT true, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT academic_cohorts_pkey PRIMARY KEY (id), 

	CONSTRAINT academic_cohorts_cohort_code_key UNIQUE NULLS DISTINCT (cohort_code)

);



-- Table: public.curriculum_plans

CREATE TABLE public.curriculum_plans (

	id SERIAL NOT NULL, 

	major_code VARCHAR(30) DEFAULT '7480104'::character varying NOT NULL, 

	major_name VARCHAR(150) DEFAULT 'Hệ Thống Thông Tin'::character varying NOT NULL, 

	cohort VARCHAR(20) DEFAULT 'K23'::character varying NOT NULL, 

	class_name VARCHAR(50), 

	academic_year VARCHAR(50) NOT NULL, 

	semester_index INTEGER NOT NULL, 

	semester_name VARCHAR(50) NOT NULL, 

	subject_code VARCHAR(30) NOT NULL, 

	subject_name VARCHAR(255) NOT NULL, 

	credits_structure VARCHAR(50), 

	credits INTEGER DEFAULT 3 NOT NULL, 

	subject_type VARCHAR(30) DEFAULT 'mandatory'::character varying NOT NULL, 

	difficulty_base NUMERIC(3, 1) DEFAULT 1.0, 

	prerequisite VARCHAR(255), 

	cumulative_credits INTEGER DEFAULT 0, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT curriculum_plans_pkey PRIMARY KEY (id), 

	CONSTRAINT unique_curriculum_record UNIQUE NULLS DISTINCT (class_name, cohort, semester_index, subject_code), 

	CONSTRAINT curriculum_plans_semester_index_check CHECK (semester_index >= 1 AND semester_index <= 15), 

	CONSTRAINT curriculum_plans_subject_type_check CHECK (subject_type::text = ANY (ARRAY['mandatory'::character varying, 'elective'::character varying]::text[]))

);



-- Table: public.student_course_grades

CREATE TABLE public.student_course_grades (

	id SERIAL NOT NULL, 

	user_id INTEGER NOT NULL, 

	subject_code VARCHAR(30) NOT NULL, 

	subject_name VARCHAR(255) NOT NULL, 

	credits INTEGER DEFAULT 3 NOT NULL, 

	grade_letter VARCHAR(10) DEFAULT 'B'::character varying, 

	grade_number NUMERIC(3, 2) DEFAULT 3.0, 

	is_passed BOOLEAN DEFAULT true, 

	semester_learned INTEGER DEFAULT 1, 

	academic_year VARCHAR(50) DEFAULT '2025-2026'::character varying, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT student_course_grades_pkey PRIMARY KEY (id), 

	CONSTRAINT student_course_grades_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 

	CONSTRAINT unique_user_subject_grade UNIQUE NULLS DISTINCT (user_id, subject_code)

);



-- Table: public.users

CREATE TABLE public.users (

	id SERIAL NOT NULL, 

	auth_user_id UUID, 

	zalo_id VARCHAR(100), 

	google_id VARCHAR(100), 

	email VARCHAR(255), 

	password_hash VARCHAR(255), 

	name VARCHAR(255) NOT NULL, 

	avatar TEXT, 

	role VARCHAR(50) DEFAULT 'student'::character varying NOT NULL, 

	custom_permissions TEXT[] DEFAULT ARRAY[]::text[], 

	student_code VARCHAR(30), 

	class_name VARCHAR(50), 

	cohort VARCHAR(20), 

	faculty VARCHAR(100), 

	total_credits INTEGER DEFAULT 0, 

	assigned_subject VARCHAR(150), 

	is_active BOOLEAN DEFAULT true, 

	is_verified BOOLEAN DEFAULT false, 

	verification_status VARCHAR(20) DEFAULT 'pending'::character varying, 

	is_locked BOOLEAN DEFAULT false, 

	lock_until TIMESTAMP WITH TIME ZONE, 

	lock_reason TEXT, 

	warning_count INTEGER DEFAULT 0, 

	warning_reason TEXT, 

	xp_points INTEGER DEFAULT 0, 

	current_streak INTEGER DEFAULT 0, 

	longest_streak INTEGER DEFAULT 0, 

	streak_freeze_count INTEGER DEFAULT 1, 

	last_active_date DATE DEFAULT CURRENT_DATE, 

	otp_code VARCHAR(6), 

	otp_expires_at TIMESTAMP WITH TIME ZONE, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	last_warning_reason TEXT, 

	CONSTRAINT users_pkey PRIMARY KEY (id), 

	CONSTRAINT users_auth_user_id_key UNIQUE NULLS DISTINCT (auth_user_id), 

	CONSTRAINT users_email_key UNIQUE NULLS DISTINCT (email), 

	CONSTRAINT users_google_id_key UNIQUE NULLS DISTINCT (google_id), 

	CONSTRAINT users_student_code_key UNIQUE NULLS DISTINCT (student_code), 

	CONSTRAINT users_zalo_id_key UNIQUE NULLS DISTINCT (zalo_id), 

	CONSTRAINT users_role_check CHECK (role::text = ANY (ARRAY['student'::character varying, 'teacher'::character varying, 'super_admin'::character varying]::text[]))

);



-- Table: public.schedules

CREATE TABLE public.schedules (

	id SERIAL NOT NULL, 

	schedule_scope VARCHAR(20) DEFAULT 'academic'::character varying NOT NULL, 

	user_id INTEGER, 

	student_code VARCHAR(30), 

	faculty_major VARCHAR(100), 

	class_name VARCHAR(50), 

	cohort VARCHAR(20), 

	title VARCHAR(255) NOT NULL, 

	subject_code VARCHAR(30), 

	curriculum_plan_id INTEGER, 

	credits INTEGER DEFAULT 3, 

	teacher_name VARCHAR(100), 

	room VARCHAR(100), 

	schedule_type VARCHAR(30) DEFAULT 'study'::character varying, 

	day_of_week INTEGER, 

	specific_date DATE, 

	start_period INTEGER, 

	end_period INTEGER, 

	time_slot VARCHAR(50), 

	note TEXT, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT schedules_pkey PRIMARY KEY (id), 

	CONSTRAINT schedules_curriculum_plan_id_fkey FOREIGN KEY(curriculum_plan_id) REFERENCES public.curriculum_plans (id) ON DELETE SET NULL, 

	CONSTRAINT schedules_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 

	CONSTRAINT schedules_day_of_week_check CHECK (day_of_week >= 2 AND day_of_week <= 8), 

	CONSTRAINT schedules_schedule_scope_check CHECK (schedule_scope::text = ANY (ARRAY['academic'::character varying, 'personal'::character varying]::text[])), 

	CONSTRAINT schedules_schedule_type_check CHECK (schedule_type::text = ANY (ARRAY['study'::character varying, 'exam'::character varying, 'practice'::character varying, 'custom'::character varying]::text[]))

);



-- Table: public.admin_library_resources

CREATE TABLE public.admin_library_resources (

	id SERIAL NOT NULL, 

	faculty_majors TEXT[] NOT NULL, 

	academic_year INTEGER DEFAULT 1 NOT NULL, 

	semester INTEGER DEFAULT 1 NOT NULL, 

	subject_name VARCHAR(255) NOT NULL, 

	is_reference BOOLEAN DEFAULT false, 

	resource_type VARCHAR(20) NOT NULL, 

	title VARCHAR(255) NOT NULL, 

	file_type VARCHAR(20), 

	file_size VARCHAR(50), 

	download_url TEXT DEFAULT '#'::text, 

	embed_url TEXT, 

	duration VARCHAR(20), 

	author VARCHAR(100) DEFAULT 'Ban Đào Tạo'::character varying, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	sub_category VARCHAR(50) DEFAULT 'lecture_slide'::character varying, 

	is_published BOOLEAN DEFAULT true, 

	view_count INTEGER DEFAULT 0, 

	download_count INTEGER DEFAULT 0, 

	curriculum_subject_code VARCHAR(30), 

	CONSTRAINT admin_library_resources_pkey PRIMARY KEY (id), 

	CONSTRAINT admin_library_resources_resource_type_check CHECK (resource_type::text = ANY (ARRAY['doc'::character varying, 'video'::character varying]::text[]))

);



-- Table: public.curriculum_roadmap_templates

CREATE TABLE public.curriculum_roadmap_templates (

	id SERIAL NOT NULL, 

	faculty_major VARCHAR(100) NOT NULL, 

	academic_year INTEGER DEFAULT 1 NOT NULL, 

	semester INTEGER DEFAULT 1 NOT NULL, 

	goal_level VARCHAR(50) NOT NULL, 

	daily_pace INTEGER DEFAULT 15 NOT NULL, 

	weekly_pattern JSONB NOT NULL, 

	subjects_covered TEXT[] NOT NULL, 

	usage_count INTEGER DEFAULT 1, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT curriculum_roadmap_templates_pkey PRIMARY KEY (id), 

	CONSTRAINT unique_shared_roadmap UNIQUE NULLS DISTINCT (faculty_major, academic_year, semester, goal_level, daily_pace)

);



-- Table: public.subject_learning_weights

CREATE TABLE public.subject_learning_weights (

	id SERIAL NOT NULL, 

	user_id INTEGER NOT NULL, 

	subject_name VARCHAR(150) NOT NULL, 

	credits INTEGER DEFAULT 3, 

	weakness_score NUMERIC(4, 2) DEFAULT 0.50, 

	exam_urgency NUMERIC(4, 2) DEFAULT 0.50, 

	calculated_weight NUMERIC(5, 2) NOT NULL, 

	updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT subject_learning_weights_pkey PRIMARY KEY (id), 

	CONSTRAINT subject_learning_weights_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 

	CONSTRAINT unique_user_subject_weight UNIQUE NULLS DISTINCT (user_id, subject_name)

);



-- Table: public.learning_timelines

CREATE TABLE public.learning_timelines (

	id SERIAL NOT NULL, 

	user_id INTEGER NOT NULL, 

	subject VARCHAR(150) NOT NULL, 

	goal_level VARCHAR(50) NOT NULL, 

	timeline_date DATE NOT NULL, 

	time_slot VARCHAR(50) NOT NULL, 

	task_type VARCHAR(50) NOT NULL, 

	title VARCHAR(255) NOT NULL, 

	description TEXT, 

	duration_minutes INTEGER DEFAULT 15, 

	is_completed BOOLEAN DEFAULT false, 

	action_target VARCHAR(50) DEFAULT 'tasks'::character varying, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT learning_timelines_pkey PRIMARY KEY (id), 

	CONSTRAINT learning_timelines_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE

);



-- Table: public.streak_logs

CREATE TABLE public.streak_logs (

	id SERIAL NOT NULL, 

	user_id INTEGER NOT NULL, 

	activity_date DATE NOT NULL, 

	xp_earned INTEGER DEFAULT 20, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT streak_logs_pkey PRIMARY KEY (id), 

	CONSTRAINT streak_logs_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 

	CONSTRAINT unique_user_daily_activity UNIQUE NULLS DISTINCT (user_id, activity_date)

);



-- Table: public.questions

CREATE TABLE public.questions (

	id SERIAL NOT NULL, 

	subject VARCHAR(150) NOT NULL, 

	subject_code VARCHAR(50), 

	difficulty VARCHAR(50) DEFAULT 'Căn bản'::character varying, 

	question TEXT NOT NULL, 

	options JSONB NOT NULL, 

	answer VARCHAR(10) NOT NULL, 

	explain TEXT, 

	flashcard_data JSONB, 

	is_verified BOOLEAN DEFAULT false, 

	usage_count INTEGER DEFAULT 0, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT questions_pkey PRIMARY KEY (id), 

	CONSTRAINT unique_subject_question_content UNIQUE NULLS DISTINCT (subject, question)

);



-- Table: public.exam_tests

CREATE TABLE public.exam_tests (

	id SERIAL NOT NULL, 

	title VARCHAR(255) NOT NULL, 

	subject_name VARCHAR(150) NOT NULL, 

	subject_code VARCHAR(50), 

	faculty_major VARCHAR(100) DEFAULT 'Hệ Thống Thông Tin'::character varying, 

	academic_year INTEGER DEFAULT 1, 

	semester INTEGER DEFAULT 1, 

	duration_minutes INTEGER DEFAULT 45, 

	pass_score INTEGER DEFAULT 5, 

	total_questions INTEGER DEFAULT 0, 

	is_published BOOLEAN DEFAULT true, 

	exam_type VARCHAR(30) DEFAULT 'multiple_choice'::character varying, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT exam_tests_pkey PRIMARY KEY (id)

);



-- Table: public.exam_test_items

CREATE TABLE public.exam_test_items (

	id SERIAL NOT NULL, 

	exam_id INTEGER NOT NULL, 

	question_id INTEGER NOT NULL, 

	order_index INTEGER DEFAULT 1, 

	CONSTRAINT exam_test_items_pkey PRIMARY KEY (id), 

	CONSTRAINT exam_test_items_exam_id_fkey FOREIGN KEY(exam_id) REFERENCES public.exam_tests (id) ON DELETE CASCADE, 

	CONSTRAINT exam_test_items_question_id_fkey FOREIGN KEY(question_id) REFERENCES public.questions (id) ON DELETE CASCADE, 

	CONSTRAINT unique_exam_question UNIQUE NULLS DISTINCT (exam_id, question_id)

);



-- Table: public.quiz_answer_attempts

CREATE TABLE public.quiz_answer_attempts (

	id SERIAL NOT NULL, 

	user_id INTEGER NOT NULL, 

	question_id INTEGER, 

	subject VARCHAR(150) NOT NULL, 

	is_correct BOOLEAN NOT NULL, 

	selected_answer VARCHAR(10), 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT quiz_answer_attempts_pkey PRIMARY KEY (id), 

	CONSTRAINT quiz_answer_attempts_question_id_fkey FOREIGN KEY(question_id) REFERENCES public.questions (id) ON DELETE SET NULL, 

	CONSTRAINT quiz_answer_attempts_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE

);



-- Table: public.system_ai_settings

CREATE TABLE public.system_ai_settings (

	id SERIAL NOT NULL, 

	daily_token_limit_per_user INTEGER DEFAULT 15000, 

	max_questions_per_gen INTEGER DEFAULT 5, 

	enable_ai_global BOOLEAN DEFAULT true, 

	cache_ttl_hours INTEGER DEFAULT 24, 

	updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT system_ai_settings_pkey PRIMARY KEY (id)

);



-- Table: public.faculty_majors

CREATE TABLE public.faculty_majors (

	id SERIAL NOT NULL, 

	major_code VARCHAR(20) NOT NULL, 

	major_name VARCHAR(150) NOT NULL, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	total_years NUMERIC(3, 1) DEFAULT 4, 

	semesters_per_year INTEGER DEFAULT 3, 

	total_credits_required INTEGER DEFAULT 130, 

	is_active BOOLEAN DEFAULT true, 

	applied_cohort VARCHAR(50) DEFAULT 'ALL'::character varying, 

	CONSTRAINT faculty_majors_pkey PRIMARY KEY (id), 

	CONSTRAINT faculty_majors_major_code_key UNIQUE NULLS DISTINCT (major_code), 

	CONSTRAINT faculty_majors_major_name_key UNIQUE NULLS DISTINCT (major_name)

);



-- Table: public.ai_token_logs

CREATE TABLE public.ai_token_logs (

	id SERIAL NOT NULL, 

	user_id INTEGER NOT NULL, 

	feature_type VARCHAR(50) NOT NULL, 

	prompt_tokens INTEGER DEFAULT 0, 

	completion_tokens INTEGER DEFAULT 0, 

	total_tokens INTEGER DEFAULT 0, 

	cost_usd NUMERIC(10, 6) DEFAULT 0.000000, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT ai_token_logs_pkey PRIMARY KEY (id), 

	CONSTRAINT ai_token_logs_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE

);



-- Table: public.community_messages

CREATE TABLE public.community_messages (

	id SERIAL NOT NULL, 

	user_id INTEGER NOT NULL, 

	category VARCHAR(50) DEFAULT 'all'::character varying, 

	content TEXT NOT NULL, 

	image_url TEXT, 

	is_ai BOOLEAN DEFAULT false, 

	reply_to JSONB, 

	is_recalled BOOLEAN DEFAULT false, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT community_messages_pkey PRIMARY KEY (id), 

	CONSTRAINT community_messages_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE

);



-- Table: public.faculty_broadcasts

CREATE TABLE public.faculty_broadcasts (

	id SERIAL NOT NULL, 

	created_by INTEGER, 

	title VARCHAR(255) NOT NULL, 

	content TEXT NOT NULL, 

	type VARCHAR(30) DEFAULT 'info'::character varying, 

	target_major VARCHAR(100) DEFAULT 'ALL'::character varying, 

	is_active BOOLEAN DEFAULT true, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT faculty_broadcasts_pkey PRIMARY KEY (id), 

	CONSTRAINT faculty_broadcasts_created_by_fkey FOREIGN KEY(created_by) REFERENCES public.users (id) ON DELETE SET NULL, 

	CONSTRAINT faculty_broadcasts_type_check CHECK (type::text = ANY (ARRAY['urgent'::character varying, 'info'::character varying, 'event'::character varying, 'exam'::character varying]::text[]))

);



-- Table: public.admin_audit_logs

CREATE TABLE public.admin_audit_logs (

	id SERIAL NOT NULL, 

	actor_id INTEGER, 

	actor_name VARCHAR(100) NOT NULL, 

	actor_role VARCHAR(30) NOT NULL, 

	action VARCHAR(100) NOT NULL, 

	target VARCHAR(150), 

	details TEXT, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT admin_audit_logs_pkey PRIMARY KEY (id), 

	CONSTRAINT admin_audit_logs_actor_id_fkey FOREIGN KEY(actor_id) REFERENCES public.users (id) ON DELETE SET NULL

);



-- Table: public.admin_access_requests

CREATE TABLE public.admin_access_requests (

	id SERIAL NOT NULL, 

	full_name VARCHAR(150) NOT NULL, 

	email VARCHAR(150) NOT NULL, 

	reason TEXT, 

	requested_role VARCHAR(50) DEFAULT 'instructor'::character varying, 

	status VARCHAR(20) DEFAULT 'pending'::character varying, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	CONSTRAINT admin_access_requests_pkey PRIMARY KEY (id), 

	CONSTRAINT admin_access_requests_email_key UNIQUE NULLS DISTINCT (email), 

	CONSTRAINT admin_access_requests_requested_role_check CHECK (requested_role::text = ANY (ARRAY['instructor'::character varying, 'moderator'::character varying]::text[])), 

	CONSTRAINT admin_access_requests_status_check CHECK (status::text = ANY (ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying]::text[]))

);



-- Table: public.ai_tasks

CREATE TABLE public.ai_tasks (

	id VARCHAR(100) NOT NULL, 

	user_id INTEGER, 

	feature_id VARCHAR(50) NOT NULL, 

	content_hash VARCHAR(64), 

	doc_name VARCHAR(255), 

	status VARCHAR(20) NOT NULL, 

	config JSONB, 

	result_data JSONB, 

	error_message TEXT, 

	is_saved BOOLEAN DEFAULT false, 

	hidden_in_history BOOLEAN DEFAULT false, 

	is_daily BOOLEAN DEFAULT false, 

	daily_date DATE, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	source TEXT DEFAULT 'Kiến thức chung AI'::text, 

	CONSTRAINT ai_tasks_pkey PRIMARY KEY (id), 

	CONSTRAINT ai_tasks_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE, 

	CONSTRAINT ai_tasks_status_check CHECK (status::text = ANY (ARRAY['loading'::character varying, 'done'::character varying, 'error'::character varying]::text[]))

);



-- Table: public.user_documents

CREATE TABLE public.user_documents (

	id VARCHAR(100) NOT NULL, 

	user_id INTEGER NOT NULL, 

	name VARCHAR(255) NOT NULL, 

	size VARCHAR(50), 

	content TEXT NOT NULL, 

	download_url TEXT DEFAULT ''::text, 

	created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP, 

	subject VARCHAR(150), 

	type VARCHAR(50) DEFAULT 'DOCUMENT'::character varying, 

	CONSTRAINT user_documents_pkey PRIMARY KEY (id), 

	CONSTRAINT user_documents_user_id_fkey FOREIGN KEY(user_id) REFERENCES public.users (id) ON DELETE CASCADE

);



